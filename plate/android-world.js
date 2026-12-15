import {locusReading} from './locus-canvas.js';
import {avatarCrownHeight,avatarRadius} from './plate-camera.js';

// This canvas only supplies glyphs to a material. Nothing is attached to the
// document, and neither keyboard nor viewport is resized by the world object.
function typeset(document,lines,limit){
  const sheet=document.createElement('canvas'),ctx=sheet.getContext('2d');
  const pad=10,rows=[];
  let width=0,height=pad;
  for(const [i,line] of lines.entries()){
    const font=i?'15px monospace':'bold 18px monospace';
    ctx.font=font;
    const emit=text=>{
      const leading=i?19:24;
      rows.push({text,font,title:!i,y:height+leading/2});
      width=Math.max(width,ctx.measureText(text).width);
      height+=leading;
    };
    let row='';
    for(const word of String(line).split(/\s+/)){
      const next=row?row+' '+word:word;
      if(ctx.measureText(next).width<=limit-pad*2){row=next;continue;}
      if(row)emit(row);
      row='';
      for(const char of word){
        if(row && ctx.measureText(row+char).width>limit-pad*2){emit(row);row='';}
        row+=char;
      }
    }
    if(row)emit(row);
  }
  sheet.width=Math.ceil(width+2*pad)*2;sheet.height=(height+pad)*2;
  ctx.scale(2,2);
  ctx.fillStyle='#081716';ctx.fillRect(0,0,sheet.width/2,sheet.height/2);
  ctx.textBaseline='middle';
  for(const {font,text,title,y} of rows){
    ctx.font=font;ctx.fillStyle=title?'#b8f0df':'#e3eeea';
    // Keep the original panel dimensions and world hit area.
    locusReading.fill(ctx,text,pad,y,sheet.width/2-pad*2);
  }
  return sheet;
}

function billboard(T,image){
  const texture=new T.CanvasTexture(image);
  texture.minFilter=T.LinearFilter;texture.generateMipmaps=false;
  const material=new T.MeshBasicMaterial({map:texture,side:T.DoubleSide});
  const plane=new T.Mesh(new T.PlaneGeometry(1,1),material);
  plane.userData.androidBillboard=true;
  return plane;
}

// A walk has horizontal coordinates only. Retain the recorder's local north
// axis, break segments at gaps and extrude each stroke into a solid in MAX.
export function walkingModel(T,points,width,height){
  const group=new T.Group(),extent=new T.Box3();
  const coords=points.map(p=>{
    if(!Number.isFinite(p?.xMetres)||!Number.isFinite(p?.zMetres))return null;
    const v=new T.Vector3(p.xMetres,p.zMetres,0);
    extent.expandByPoint(v);
    return v;
  });
  if(extent.isEmpty())return group;
  const center=extent.getCenter(new T.Vector3()),size=extent.getSize(new T.Vector3());
  const scale=Math.min((width-12)/Math.max(5,size.x),(height-12)/Math.max(5,size.y));
  const vertices=[],faces=[];
  let prior=null,last=null;
  for(const [index,p] of coords.entries()){
    if(!p){prior=null;continue;}
    p.sub(center).multiplyScalar(scale);
    if(prior && !points[index].segmentStart && p.distanceToSquared(prior)>0){
      const tangent=p.clone().sub(prior).normalize(),offset=new T.Vector3(-tangent.y,tangent.x,0).multiplyScalar(2);
      const base=vertices.length/3;
      for(const v of [prior,p]){
        vertices.push(v.x-offset.x,v.y-offset.y,0,v.x+offset.x,v.y+offset.y,0,v.x,v.y,2);
      }
      faces.push(base,base+1,base+2,base+3,base+5,base+4);
      for(let i=0;i<3;i++){
        const a=base+i,b=base+(i+1)%3;
        faces.push(a,b,b+3,a,b+3,a+3);
      }
    }
    prior=last=p;
  }
  if(vertices.length){
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
    geometry.setIndex(faces);
    group.add(new T.Mesh(geometry,new T.MeshBasicMaterial({color:0xb8f0df,side:T.DoubleSide})));
  }
  const end=new T.Mesh(new T.OctahedronGeometry(5),new T.MeshBasicMaterial({color:0xe3eeea}));
  end.position.copy(last);group.add(end);
  return group;
}

// Preserve native coordinates and relative depth. Center the captured surface
// as a single rigid object in the same frame used by the camera assessment.
export function atlasModel(T,capture,width,height){
  const positions=[],colors=[],color=new T.Color();
  for(const {vertices,color:rgb} of capture.triangles){
    if(!Array.isArray(vertices) || vertices.length!==3 ||
      !vertices.every(v=>Array.isArray(v)&&v.length===3&&v.every(Number.isFinite)))continue;
    color.setHex(rgb);
    for(const point of vertices){positions.push(...point);colors.push(color.r,color.g,color.b);}
  }
  if(!positions.length)return new T.Group();
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geometry.rotateY((Number(capture.bearingDeg)||0)*Math.PI/180);
  geometry.center();
  const size=geometry.boundingBox.getSize(new T.Vector3());
  const fit=Math.min(width/Math.max(1,size.x),height/Math.max(1,size.y),height/Math.max(1,size.z));
  const mesh=new T.Mesh(geometry,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide}));
  mesh.scale.setScalar(fit);
  return mesh;
}

function disposeChildren(root){
  root.traverse(object=>{
    object.material?.map?.dispose();
    object.material?.dispose();
    object.geometry?.dispose();
  });
  root.clear();
}

function canvasMeshes(T,root,facePaint){
  const meshes=[];
  root.traverseVisible(object=>{
    if(!object.isMesh)return;
    const geo=object.geometry,position=geo.getAttribute('position');
    const indices=geo.index?.array??Array.from({length:position.count},(_,i)=>i);
    const points=Array.from({length:position.count},(_,i)=>
      new T.Vector3().fromBufferAttribute(position,i).applyMatrix4(object.matrixWorld));
    meshes.push({object,points,indices,facePaint:facePaint(object,indices),centerField:false});
  });
  return meshes;
}

// Capture the requested viewing direction once, at the existing third-person
// forward focus. Only the two flat materials billboard after placement. Neither
// the anchor nor any model position is tied to subsequent camera motion.
export function showAndroidWorld({id,lines=[],trail=[],content,renderer,placement={},invalidate=()=>{}}){
  const T=globalThis.THREE,root=new T.Group();
  root.name='MAX · '+id;
  let camera,canvas,homeMap,checkHit,detach,contact,closed=false;
  let label,photo,model,layout,software;
  const state={lines,trail,content};
  const previewReady=()=>{
    if(closed || !photo)return;
    photo.material.map.needsUpdate=true;
    invalidate();
  };
  function clear(){
    photo?.material.map.image.removeEventListener('max-preview-ready',previewReady);
    disposeChildren(root);
    label=photo=model=software=null;
  }
  function build(){
    clear();
    const {width,height}=layout;
    const capture=state.content?.androidGeometry;
    const image=state.content?.androidMark ? state.content : null;
    const path=state.trail?.length>0;
    const hasModel=!!(capture||image||path);
    const wide=hasModel && width>height;
    const gap=10;
    const text=typeset(canvas.ownerDocument,state.lines,Math.min(640,wide?width/2:width));
    label=billboard(T,text);root.add(label);
    const tw=text.width/2,th=text.height/2;
    const textFit=Math.min(1,height/th);
    label.scale.set(tw*textFit,th*textFit,1);
    if(hasModel){
      const w=Math.max(16,wide?width-label.scale.x-gap:width);
      const h=Math.max(16,wide?height:height-label.scale.y-gap);
      const extent=Math.min(w,h);
      let mw=extent,mh=extent;
      if(image){
        const fit=Math.min(w/image.width,h/image.height);
        mw=image.width*fit;mh=image.height*fit;
        model=photo=billboard(T,image);
        photo.scale.set(mw,mh,1);
        image.addEventListener('max-preview-ready',previewReady);
      }else if(capture){
        model=atlasModel(T,capture,extent,extent);
      }else{
        model=walkingModel(T,state.trail,extent,extent);
      }
      root.add(model);
      if(wide){
        label.position.x=-(mw+gap)/2;
        model.position.x=(label.scale.x+gap)/2;
      }else{
        label.position.y=(mh+gap)/2;
        model.position.y=-(label.scale.y+gap)/2;
      }
    }
  }

  function mark(event){
    if(!root.visible || !photo || !checkHit)return false;
    const rect=canvas.getBoundingClientRect(),x=event.clientX,y=event.clientY;
    if(!rect.width || !rect.height)return false;
    const ray=new T.Raycaster();
    ray.setFromCamera({x:2*(x-rect.left)/rect.width-1,y:1-2*(y-rect.top)/rect.height},camera);
    const hit=ray.intersectObject(photo,false)[0];
    if(!hit?.uv || !checkHit(ray,photo,hit,x,y))return false;
    const image=photo.material.map.image;
    image.androidMark?.(hit.uv.x*image.width,(1-hit.uv.y)*image.height);
    return true;
  }
  function down(event){
    if(!photo || !event.isPrimary || event.button!==0){contact=null;return;}
    contact={id:event.pointerId,x:event.clientX,y:event.clientY};
  }
  function moved(event){
    if(contact && Math.hypot(event.clientX-contact.x,event.clientY-contact.y)>=6)contact=null;
  }
  function up(event){
    moved(event);
    if(contact && event.pointerId===contact.id && mark(event))event.preventDefault();
    contact=null;
  }
  function cancel(){contact=null;}
  function frame(lens,origin,target,mapId,hitTest){
    camera=lens;checkHit=hitTest;
    if(!layout){
      canvas=target;homeMap=mapId;
      const forward=new T.Vector3(0,0,-1).applyQuaternion(camera.quaternion);
      const depth=Math.max(0,origin.clone().sub(camera.position).dot(forward))+avatarCrownHeight*2;
      const pixels=canvas.clientHeight || canvas.height;
      const unit=2*depth/(pixels*Math.abs(camera.projectionMatrix.elements[5]));
      const width=Math.max(80,(canvas.clientWidth || canvas.width)-2*avatarRadius);
      const height=Math.max(48,pixels/2-avatarRadius);
      layout={width,height};
      root.position.copy(camera.position).addScaledVector(forward,depth);
      root.position.addScaledVector(new T.Vector3(0,1,0).applyQuaternion(camera.quaternion),unit*height/2);
      root.quaternion.copy(camera.quaternion);root.scale.setScalar(unit);
      if(placement.position){
        homeMap=placement.map;
        root.position.copy(placement.position);
        root.quaternion.copy(placement.rotation);
        root.scale.copy(placement.scale);
        layout=placement.layout;
      }else{
        Object.assign(placement,{map:homeMap,position:root.position.clone(),rotation:root.quaternion.clone(),
          scale:root.scale.clone(),layout});
      }
      canvas.dataset.androidWorld=id;
      canvas.addEventListener('pointerdown',down);
      canvas.addEventListener('pointermove',moved);
      canvas.addEventListener('pointerup',up);
      canvas.addEventListener('pointercancel',cancel);
      build();
    }
    root.visible=mapId===homeMap;
    if(!root.visible)return;
    const rotation=root.quaternion.clone().invert().multiply(camera.quaternion);
    if(!label.quaternion.equals(rotation)){
      label.quaternion.copy(rotation);
      photo?.quaternion.copy(rotation);
      software=null;
    }
    root.updateMatrixWorld(true);
  }
  function close(){
    if(closed)return;
    closed=true;contact=null;
    if(canvas){
      canvas.removeEventListener('pointerdown',down);
      canvas.removeEventListener('pointermove',moved);
      canvas.removeEventListener('pointerup',up);
      canvas.removeEventListener('pointercancel',cancel);
      delete canvas.dataset.androidWorld;
    }
    detach?.();clear();
  }
  // The WebGL court draws cabinet names in a separate text pass. A name
  // behind the opaque part of a billboard must obey its depth as well.
  function opaqueBounds(width,height){
    if(!root.visible)return [];
    const bounds=[];
    for(const plane of [label,photo]){
      if(!plane)continue;
      const center=plane.getWorldPosition(new T.Vector3()).applyMatrix4(camera.matrixWorldInverse);
      const depth=-center.z;
      if(depth<camera.near || depth>camera.far)continue;
      center.applyMatrix4(camera.projectionMatrix);
      const x=(center.x+1)*width/2,y=(1-center.y)*height/2;
      const size=plane.getWorldScale(new T.Vector3()),p=camera.projectionMatrix.elements;
      const dx=size.x*p[0]*width/(4*depth),dy=size.y*p[5]*height/(4*depth);
      bounds.push({left:x-dx,right:x+dx,top:y-dy,bottom:y+dy,depth});
    }
    return bounds;
  }
  function update(patch){
    if(closed)return;
    const changed=patch.content!==undefined && patch.content!==state.content ||
      patch.lines && JSON.stringify(patch.lines)!==JSON.stringify(state.lines) ||
      patch.trail && JSON.stringify(patch.trail)!==JSON.stringify(state.trail);
    Object.assign(state,patch);
    if(changed && layout)build();
  }
  const softwareItems=facePaint=>software??=canvasMeshes(T,root,facePaint);
  detach=renderer.mountAndroidWorld({root,frame,close,softwareItems,opaqueBounds});
  return {update,close};
}
