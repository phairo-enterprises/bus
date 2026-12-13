// Sprite.center is measured from the lower-left corner in Three.
export function billboardBorder(x,y,width,height,center,rotation,out={}) {
  const c=Math.cos(rotation),s=Math.sin(rotation),dx=(.5-center.x)*width,dy=(.5-center.y)*height;
  out.x=x+c*dx-s*dy;out.y=y-s*dx-c*dy;
  out.halfW=(Math.abs(c)*width+Math.abs(s)*height)/2;
  out.halfH=(Math.abs(s)*width+Math.abs(c)*height)/2;
  return out;
}

// World geometry carries an enclosing 3D border. Linked children share their
// parent's plane tests. A billboard can face any direction, so its world
// border encloses every orientation; its final border is a screen rectangle.
const measuredGeometry=new WeakMap();

// Three updates position versions on CPU edits, but does not invalidate a precomputed local box.
export function geometryBounds(geometry){
  const positions=geometry.attributes.position;
  const version=positions?.data?.version??positions?.version;
  const previous=measuredGeometry.get(geometry);
  if(!geometry.boundingBox || (previous?previous.positions!==positions || previous.version!==version:version>0)){
    geometry.computeBoundingBox();
  }
  if(!previous || previous.positions!==positions || previous.version!==version){
    measuredGeometry.set(geometry,{positions,version});
  }
  return geometry.boundingBox;
}

function bound(m,i,a,b,side){
  const x=m[i],y=m[i+4],z=m[i+8];
  return side(x*a.x,x*b.x)+side(y*a.y,y*b.y)+side(z*a.z,z*b.z)+m[i+12];
}

// Each affine output axis is independent. Choose the endpoints of the
// three signed products, then add in the same order as Vector3.applyMatrix4.
// Projective and nonfinite cases retain the full eight-corner transform.
function worldBox(box,matrix){
  const m=matrix.elements;
  if(box.isEmpty() || m[3]!==0 || m[7]!==0 || m[11]!==0 || m[15]!==1)return box.applyMatrix4(matrix);
  const {min:a,max:b}=box;
  const loX=bound(m,0,a,b,Math.min),loY=bound(m,1,a,b,Math.min),loZ=bound(m,2,a,b,Math.min);
  const hiX=bound(m,0,a,b,Math.max),hiY=bound(m,1,a,b,Math.max),hiZ=bound(m,2,a,b,Math.max);
  if(!Number.isFinite(loX+loY+loZ+hiX+hiY+hiZ))return box.applyMatrix4(matrix);
  a.set(loX,loY,loZ);
  b.set(hiX,hiY,hiZ);
  return box;
}

export function createRenderBorders(T) {
  const position=new T.Vector3(),scale=new T.Vector3(),span=new T.Vector3();
  const viewMatrix=new T.Matrix4(),paneMatrix=new T.Matrix4(),frustum=new T.Frustum();
  const records=new Map(),nodeByObject=new WeakMap(),moving=new Set(),rejected=new Set(),muted=[];
  const translated=new Set(),target=new T.Vector3(),inverseParent=new T.Matrix4();
  let staticTree=null,stage=null;
  const terrainTrees=new Map();
  const fixedSprites=new Set(),movingSprites=new Set(),unculledSprites=[];
  const imageBorder={};
  const meshRaycast=T.Mesh.prototype.raycast;
  let pickOrder=[],pickMatches=new Uint8Array();

  function node(object) {
    const n={object,box:new T.Box3(),children:[]};
    if(object)nodeByObject.set(object,n);
    return n;
  }
  function measure(n,sprites) {
    const {object,box}=n;
    box.makeEmpty();
    n.screenSized=object.isSprite && object.material.sizeAttenuation===false;
    if(object.isSprite) {
      sprites.add(object);
      position.setFromMatrixPosition(object.matrixWorld);
      scale.setFromMatrixScale(object.matrixWorld);
      const c=object.center;
      const radius=Math.hypot(Math.max(c.x,1-c.x)*scale.x,Math.max(c.y,1-c.y)*scale.y);
      box.set(position,position).expandByScalar(radius);
    } else if(object.geometry) {
      box.copy(geometryBounds(object.geometry));
      const pane=object.userData.cabinetPane;
      if(pane){
        // A newly decoded feed can change aspect after the field assignment.
        // Its complete glass aperture is known before any feed is requested.
        paneMatrix.compose(object.position,object.quaternion,scale.set(pane.width,pane.height,1));
        worldBox(box,paneMatrix.premultiply(object.parent.matrixWorld));
      }else worldBox(box,object.matrixWorld);
    }
    for(let i=0;i<object.children.length;i++){
      const child=object.children[i];
      if(n.children[i]?.object!==child)n.children[i]=node(child);
      measure(n.children[i],sprites);
      box.union(n.children[i].box);
      n.screenSized||=n.children[i].screenSized;
    }
    n.children.length=object.children.length;
  }
  // A wholly rejected static branch is a contiguous range in traversal
  // order. Skip the interior nodes and visit each root exactly once.
  function cluster(children,roots=[]) {
    if(children.length===1){roots.push(children[0].object);return children[0];}
    const n=node(null);
    n.roots=roots;n.first=roots.length;
    for(const child of children){n.box.union(child.box);n.screenSized||=child.screenSized;}
    if(children.length>8){
      n.box.getSize(span);
      const axis=span.x>span.z && span.x>span.y?'x':span.z>span.y?'z':'y';
      const mid=c=>c.box.min[axis]+c.box.max[axis];
      children.sort((a,b)=>mid(a)-mid(b));
      const half=Math.floor(children.length/2);
      n.children=[cluster(children.slice(0,half),roots),cluster(children.slice(half),roots)];
    }else{
      n.children=children;
      for(const child of children)roots.push(child.object);
    }
    n.end=roots.length;
    return n;
  }
  function add(object,dynamic=true) {
    const old=records.get(object);
    if(old){restoreRoot(old);moving.delete(old);}
    if(old?.pickIndex!==undefined)pickOrder[old.pickIndex]=null;
    const n=node(object);
    object.updateWorldMatrix(true,true);
    measure(n,dynamic?movingSprites:fixedSprites);
    records.set(object,n);
    if(dynamic)moving.add(n);
  }
  function index(root,stable) {
    restore();
    stage=root;terrainTrees.clear();records.clear();moving.clear();rejected.clear();fixedSprites.clear();movingSprites.clear();
    const fixed=[];
    pickOrder=new Array(stage.children.length);
    pickMatches=new Uint8Array(stage.children.length);
    for(const [i,object] of stage.children.entries()){
      let fixedRoot=stable.has(object);
      if(fixedRoot)object.traverse(part=>{
        const positions=part.geometry?.attributes.position;
        if(positions && (positions.data?.usage??positions.usage)!==T.StaticDrawUsage)fixedRoot=false;
      });
      add(object,!fixedRoot);
      // The moving list also contains stationary assemblies with live materials.
      // Keep their authored origins and step only the translation from that pose.
      // Live actors, activities and newly tracked markers start on the world grid.
      const data=object.userData;
      if(!fixedRoot && !data.plateOccupant && !data.translatedActivity && !data.bonusMotion){
        records.get(object).anchor=new T.Vector3().setFromMatrixPosition(object.matrixWorld);
      }
      if(fixedRoot){
        const n=records.get(object);
        fixed.push(n);
        if(object.isMesh && object.raycast===meshRaycast && object.frustumCulled && !object.children.length &&
            !object.workshopLod && !object.isInstancedMesh && !object.isSkinnedMesh &&
            !object.morphTargetInfluences?.length && !object.userData.cabinetPane){
          n.pickIndex=i;
          pickOrder[i]=object;
        }
      }
    }
    staticTree=fixed.length?cluster(fixed):null;
  }
  function pickRoots(ray) {
    if(!stage)return [];
    if(stage.raycast!==T.Object3D.prototype.raycast)return [stage];
    pickMatches.fill(0);
    const padded=new T.Box3();
    function visit(n) {
      if(n.box.isEmpty() || !ray.intersectsBox(padded.copy(n.box).expandByScalar(1e-6)))return;
      if(n.object){if(n.pickIndex!==undefined)pickMatches[n.pickIndex]=1;}
      else for(const child of n.children)visit(child);
    }
    if(staticTree)visit(staticTree);
    // Confirm misses using current transforms and geometry. A plane through
    // the ray cheaply rejects most boxes with two support-point dot products.
    const axis=Math.abs(ray.direction.z)>=Math.abs(ray.direction.y)?2:1;
    const nx=-ray.direction.getComponent(axis),other=ray.direction.x;
    const offset=-nx*ray.origin.x-other*ray.origin.getComponent(axis);
    const roots=[],plane=new T.Plane();
    for(let i=0;i<stage.children.length;i++){
      const object=stage.children[i];
      // Preserve recursive raycasts and stable distance ties for compounds,
      // off-index roots, changed layers, screen-sized sprites and live bodies.
      if(pickOrder[i]===object && !pickMatches[i] && !object.children.length &&
          object.raycast===meshRaycast && object.frustumCulled && !object.morphTargetInfluences?.length){
        const box=object.geometry?.boundingBox,m=object.matrixWorld.elements;
        if(box && m[3]===0 && m[7]===0 && m[11]===0 && m[15]===1){
          plane.normal.set(nx*m[0]+other*m[axis],nx*m[4]+other*m[4+axis],nx*m[8]+other*m[8+axis]);
          plane.constant=offset+nx*m[12]+other*m[12+axis];
          if(sideOf(box,plane)!==0)continue;
          if(!ray.intersectsBox(padded.copy(box).applyMatrix4(object.matrixWorld).expandByScalar(1e-6)))continue;
        }
      }
      roots.push(object);
    }
    return roots;
  }
  // Survey sources use the same world bounds as rendering and picking.
  // Stop descending once the adapter identifies a complete display object.
  function inBox(box,lookup,includeNested=false,metrics) {
    const matches=[];
    function visit(node){
      if(metrics)metrics.boundsTested=(metrics.boundsTested??0)+1;
      if(!box.intersectsBox(node.box))return;
      const record=node.object && lookup.get(node.object);
      if(record){
        matches.push(record);
        if(!includeNested)return;
      }
      for(const child of node.children)visit(child);
    }
    if(staticTree)visit(staticTree);
    for(const tree of terrainTrees.values())visit(tree);
    for(const node of moving)visit(node);
    return matches;
  }
  // Three rebuilds matrices for both depth and color submissions. Hold only
  // the render matrix through those passes. Simulation positions stay exact.
  function stepRoot(n,origins,radius){
    const {object,anchor,box}=n;
    position.setFromMatrixPosition(object.matrixWorld);
    target.copy(position);
    if(anchor)target.sub(anchor);
    target.set(Math.floor(target.x),-Math.floor(-target.y),Math.floor(target.z));
    if(anchor)target.add(anchor);
    if(target.equals(position) || box.isEmpty() || !origins.some(origin=>box.distanceToPoint(origin)<radius))return;
    if(object.parent){
      const parent=object.parent.matrixWorld;
      if(!parent.determinant())return;
      target.applyMatrix4(inverseParent.copy(parent).invert());
    }
    n.auto=object.matrixAutoUpdate;
    if(!n.auto)(n.original??=new T.Matrix4()).copy(object.matrix);
    translated.add(n);
    object.matrixAutoUpdate=false;
    object.matrix.setPosition(target);
    object.updateWorldMatrix(false,true);
    measure(n,movingSprites);
  }
  function restoreRoot(n){
    if(!translated.delete(n))return;
    const {object}=n;
    object.matrixAutoUpdate=n.auto;
    if(!n.auto)object.matrix.copy(n.original);
    object.updateWorldMatrix(true,true);
    measure(n,movingSprites);
  }
  function restore(){
    for(const n of translated)restoreRoot(n);
  }
  function refresh(origins,radius) {
    restore();
    movingSprites.clear();
    for(const n of moving){
      n.object.updateWorldMatrix(true,true);
      measure(n,movingSprites);
      if(origins?.length && radius>0)stepRoot(n,origins,radius);
    }
  }
  // Fully behind, fully in front, or crossing. Children of a box entirely
  // on one side inherit that result for the rest of the traversal.
  function sideOf(box,plane) {
    const {normal:v,constant}=plane,{min,max}=box;
    const high=constant+v.x*(v.x>=0?max.x:min.x)+v.y*(v.y>=0?max.y:min.y)+v.z*(v.z>=0?max.z:min.z);
    if(high< -1e-6)return -1;
    const low=constant+v.x*(v.x>=0?min.x:max.x)+v.y*(v.y>=0?min.y:max.y)+v.z*(v.z>=0?min.z:max.z);
    return low>1e-6?1:0;
  }
  // Only retain planes that actually cut the parent.
  function planesFor(box,mask){
    if(box.isEmpty())return mask;
    for(let i=0;i<6;i++){
      const bit=1<<i;
      if(!(mask&bit))continue;
      const side=sideOf(box,frustum.planes[i]);
      if(side<0)return -1;
      if(side>0)mask^=bit;
    }
    return mask;
  }
  function exclude(n){
    if(n.object){rejected.add(n.object);return;}
    const {roots,end}=n;
    for(let i=n.first;i<end;i++)rejected.add(roots[i]);
  }
  function view(camera,w,h,includeFar=true,volume=null) {
    rejected.clear();
    // Leave a physical-pixel fringe for strokes and antialiasing.
    viewMatrix.copy(camera.projectionMatrix);
    for(const i of [0,4,8,12])viewMatrix.elements[i]*=w/(w+2);
    for(const i of [1,5,9,13])viewMatrix.elements[i]*=h/(h+2);
    frustum.setFromProjectionMatrix(viewMatrix.multiply(camera.matrixWorldInverse));
    function billboardVisible(sprite) {
      position.setFromMatrixPosition(sprite.matrixWorld).applyMatrix4(camera.matrixWorldInverse);
      const depth=-position.z;
      if(depth<camera.near-1e-6 || (includeFar && depth>camera.far+1e-6))return false;
      scale.setFromMatrixScale(sprite.matrixWorld);
      if(sprite.material.sizeAttenuation===false)scale.multiplyScalar(depth);
      const p=camera.projectionMatrix.elements;
      const {x,y,halfW,halfH}=billboardBorder((1+p[0]*position.x/depth-p[8])*w/2,
        (1-p[5]*position.y/depth+p[9])*h/2,scale.x*p[0]*w/(2*depth),
        scale.y*p[5]*h/(2*depth),sprite.center,sprite.material.rotation,imageBorder);
      return x+halfW>=-1 && x-halfW<=w+1 && y+halfH>=-1 && y-halfH<=h+1;
    }
    const shadows=volume?.floorShadows??[];
    function visit(n,mask,checkRear,shadowMask) {
      if(!n.screenSized){
        mask=planesFor(n.box,mask);
        if(mask<0){exclude(n);return;}
        if(checkRear && !n.box.isEmpty()){
          const side=sideOf(n.box,volume.planes[0]);
          if(side<0){exclude(n);return;}
          checkRear=side===0;
        }
        if(shadowMask && !n.box.isEmpty()){
          for(let i=0;i<shadows.length;i++){
            const bit=1<<i;
            if(!(shadowMask & bit))continue;
            let inside=true;
            for(const plane of shadows[i]){
              const side=sideOf(n.box,plane);
              if(side<0){shadowMask &= ~bit;inside=false;break;}
              if(!side)inside=false;
            }
            if(inside){exclude(n);return;}
          }
        }
      }
      if(!mask && !checkRear && !shadowMask)return;
      if(mask && n.object?.isSprite && !n.children.length && !billboardVisible(n.object)){exclude(n);return;}
      for(const child of n.children)visit(child,mask,checkRear,shadowMask);
    }
    // Canvas clips at the avatar's near plane and extends to the live field limit.
    const mask=includeFar?63:47;
    const checkRear=Boolean(volume),shadowMask=(1<<shadows.length)-1;
    if(staticTree)visit(staticTree,mask,checkRear,shadowMask);
    for(const tree of terrainTrees.values())visit(tree,mask,checkRear,shadowMask);
    for(const n of moving)visit(n,mask,checkRear,shadowMask);
  }
  function admits(object) {
    for(let p=object;p && p!==stage;p=p.parent)if(rejected.has(p) || !p.visible)return false;
    return true;
  }
  function draw(paint) {
    // Panorama captures, minimap observations and picking retain their own view.
    for(const object of rejected)if(object.visible){object.visible=false;muted.push(object);}
    // r128's built-in sprite sphere assumes a centered, world-sized image.
    // The 2D border above is authoritative for offset and screen-sized images.
    for(const sprites of [fixedSprites,movingSprites])for(const s of sprites){
      if(s.frustumCulled && (s.center.x!==.5 || s.center.y!==.5 || s.material.sizeAttenuation===false)){
        s.frustumCulled=false;unculledSprites.push(s);
      }
    }
    try{return paint();}
    finally{
      for(const object of muted)object.visible=true;muted.length=0;
      for(const s of unculledSprites)s.frustumCulled=true;unculledSprites.length=0;
    }
  }
  function addTerrain(key,objects){
    for(const object of objects)add(object,false);
    if(objects.length)terrainTrees.set(key,cluster(objects.map(o=>records.get(o))));
  }
  function removeTerrain(key,objects){
    terrainTrees.delete(key);
    for(const object of objects){records.delete(object);rejected.delete(object);}
  }
  return {index,add,addTerrain,removeTerrain,refresh,restore,view,admits,draw,pickRoots,inBox,bounds:object=>nodeByObject.get(object).box,
    remove(object){
      const n=records.get(object);
      restoreRoot(n);
      if(n?.pickIndex!==undefined)pickOrder[n.pickIndex]=null;
      moving.delete(n);records.delete(object);
    },
    rejectedCount:()=>rejected.size};
}
