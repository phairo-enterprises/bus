import {avatarRadius} from './plate-camera.js';
import {eyeHeading} from './avatar-eye.js';

// An active projection can be empty until the first widget is restored.
const projectedRoots=new WeakMap();
export const hasAvatarHudProjection=root=>projectedRoots.has(root);

// The vehicle rides the local avatar. Its grid uses the full-size loadout's
// pixel coordinates. A cinematic pullback changes the projection, never the
// saved layout, player pose, camera, or independent command board.
export function createAvatarHud(T,root,scene){
  const vehicle=new T.Group(),grid=new T.Group();
  vehicle.name='Avatar HUD';
  vehicle.visible=false;
  vehicle.userData.kind='vehicle';
  vehicle.add(grid);
  scene.add(vehicle);
  const plates=new Map(),point=new T.Vector3(),corner=new T.Vector3();
  const offset=new T.Vector3(),inverseView=new T.Quaternion();
  // Keep coplanar keys in control order even when a resize replaces an
  // earlier widget. Three breaks transparent depth ties by creation id.
  // Reuse faces by slot so the shell and world still use normal depth.
  const faces=[];
  let used=0;
  const geometry=new T.PlaneGeometry(1,1);
  const face=(color,opacity)=>new T.MeshBasicMaterial({
    color,opacity,transparent:true,depthWrite:false,side:T.DoubleSide,toneMapped:false
  });
  const rest=face(0x103745,.86),held=face(0x25675c,.87);
  const detach=(node,plate)=>{
    node.removeAttribute('data-avatar-plane');
    node.style.removeProperty('--avatar-transform');
    grid.remove(plate);
    plates.delete(node);
  };
  function clear(){
    if(projectedRoots.get(root)===vehicle)projectedRoots.delete(root);
    for(const [node,plate] of plates)detach(node,plate);
    faces.length=0;
    vehicle.visible=false;
  }
  function destroy(){
    clear();scene.remove(vehicle);
    geometry.dispose();rest.dispose();held.dispose();
  }
  // Keep the original elements for live glyphs, map pixels and pointer
  // dispatch. Only widget faces need solid geometry. Share one unit quad
  // across the keys; no raster copy of the keyboard enters the scene.
  function mount(node){
    let plate=plates.get(node);
    if(!plate){
      plate=new T.Group();
      grid.add(plate);plates.set(node,plate);
    }
    return plate;
  }
  function keys(plate,node){
    // Previously assigned keys form a contiguous run in the face list.
    if(plate.children.length && plate.children[0]!==faces[used])plate.clear();
    let count=0;
    for(const key of node.children){
      if(!key.offsetWidth || !key.offsetHeight)continue;
      let mesh=faces[used++];
      if(!mesh){mesh=new T.Mesh(geometry,rest);faces.push(mesh);}
      if(mesh.parent!==plate)plate.add(mesh);
      count++;
      const pressed=key.hasAttribute('data-held') || key.hasAttribute('data-physical') ||
        key.getAttribute('aria-pressed')==='true';
      mesh.material=pressed?held:rest;
      mesh.scale.set(key.offsetWidth,key.offsetHeight,1);
      mesh.position.set(key.offsetLeft+key.offsetWidth/2,-(key.offsetTop+key.offsetHeight/2+(pressed?2:0)),0);
    }
    while(plate.children.length>count)plate.remove(plate.children.at(-1));
  }
  let generation=0;
  function update(state,camera,eye,anchor,view,zoom,w,h,visible){
    vehicle.position.copy(eye);
    const actor=state.actor;
    vehicle.rotation.set(-(actor.lookPitch??0),eyeHeading(actor),actor.lookRoll??0,'YXZ');
    vehicle.userData.mapId=state.mapId;
    vehicle.userData.arrival=state.arrival;
    // Ordinary play uses the native full-size grid. No layout reads or
    // additional draw calls are needed at the full-screen endpoint.
    if(!visible || view!=='director' || !anchor || !(anchor.radius>0) || !(zoom>0&&zoom<1)){
      if(plates.size || projectedRoots.get(root)===vehicle)clear();
      return;
    }
    if(projectedRoots.get(root)!==vehicle)projectedRoots.set(root,vehicle);
    generation++;used=0;
    const pixels=anchor.radius/avatarRadius;
    const unit=zoom/pixels;
    // Billboard the readable side in the vehicle frame like the avatar
    // portrait. The grid origin remains at the rendered eye in world space.
    grid.quaternion.copy(vehicle.quaternion).invert().multiply(camera.quaternion);
    grid.scale.set(unit,unit,1);
    // Separate layers along the avatar axis, so an orbit reveals their
    // relative depth without rotating the text or moving the camera.
    inverseView.copy(camera.quaternion).invert();
    offset.set(0,0,zoom-1).applyQuaternion(vehicle.quaternion).applyQuaternion(inverseView);
    vehicle.visible=true;
    function place(node,depth,widget=false){
      const width=node.offsetWidth,height=node.offsetHeight;
      if(!width||!height)return;
      const plate=mount(node);
      plate.userData.generation=generation;
      const dock=node.classList.contains('observation-map') && root.dataset.viewLayout==='second';
      const centered=widget || node.hasAttribute('data-loadout-placed');
      let x=0,y=0;
      for(let p=node;p && p!==root;p=p.offsetParent){x+=p.offsetLeft;y+=p.offsetTop;}
      const left=x-(centered||node.id==='toast'?width/2:0);
      const top=y-(centered?height/2:0);
      plate.position.set(left-anchor.x+offset.x*depth/unit,anchor.y-top+offset.y*depth/unit,offset.z*depth);
      if(widget)keys(plate,node);
      plate.userData.layout={x,y,width,height,dock,depth};
    }
    for(const node of root.querySelectorAll('.cb-widgets .cb-widget'))place(node,avatarRadius*.75,true);
    faces.length=used;
    for(const node of root.querySelectorAll('#playhud,#playbar,#toast.visible'))place(node,avatarRadius);
    for(const node of root.querySelectorAll('#map-dock .observation-map'))place(node,-avatarRadius/2);
    vehicle.updateMatrixWorld(true);
    for(const [node,plate] of plates){
      if(plate.userData.generation!==generation){detach(node,plate);continue;}
      const {x,y,width,height,dock,depth}=plate.userData.layout;
      point.setFromMatrixPosition(plate.matrixWorld).project(camera);
      corner.set(width,-height,0).applyMatrix4(plate.matrixWorld).project(camera);
      const sx=(corner.x-point.x)*w/(2*width),sy=(point.y-corner.y)*h/(2*height);
      // Each compact pane has its own viewport in the reserved bottom strip.
      // Never use the previous frame's transformed bounds for a layout input.
      const dx=dock?(1-sx)*width/2:(point.x+1)*w/2-x;
      const dy=dock?(1-sy)*height/2:(1-point.y)*h/2-y;
      const matrix='matrix('+sx+',0,0,'+sy+','+dx+','+dy+')';
      if(node.dataset.avatarPlane!==String(depth))node.dataset.avatarPlane=String(depth);
      node.style.setProperty('--avatar-transform',matrix);
    }
    vehicle.visible=plates.size>0;
  }
  // Canvas uses the same vehicle, transforms and pressed materials as WebGL.
  function paint(ctx,camera,w,h){
    if(!plates.size)return;
    ctx.save();
    for(const mesh of faces){
      point.set(-.5,.5,0).applyMatrix4(mesh.matrixWorld).project(camera);
      corner.set(.5,-.5,0).applyMatrix4(mesh.matrixWorld).project(camera);
      ctx.globalAlpha=mesh.material.opacity;
      ctx.fillStyle='#'+mesh.material.color.getHexString();
      ctx.fillRect((point.x+1)*w/2,(1-point.y)*h/2,(corner.x-point.x)*w/2,(point.y-corner.y)*h/2);
    }
    ctx.restore();
  }
  return {vehicle,update,paint,clear,destroy};
}
