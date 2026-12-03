// The blind spot carries a horizontal projector at the avatar's elevation.
// Both world renderers supply the same optical basis and observed geometry.
globalThis.ObservationMap=(()=>{
  const views=new WeakMap(),terrainMeshes=new WeakMap();
  const sizes={small:.48,medium:1,large:1.35};
  const saved=key=>{try{return localStorage.getItem('max.observation-map.'+key);}catch{return null;}};
  const save=(key,value)=>{try{localStorage.setItem('max.observation-map.'+key,value);}catch{}};
  const levels={
    low:{cap:216,density:1,models:0,primitives:0,solids:150,refresh:100},
    medium:{cap:512,density:1,models:2,primitives:2400,solids:300,refresh:80},
    full:{cap:1500,density:1.35,models:Infinity,primitives:18000,solids:500,refresh:65}
  };
  let size=saved('size'),detail=saved('detail'),opacity=.58;
  if(!Object.hasOwn(levels,detail))detail='low';
  if(!Object.hasOwn(sizes,size))size='medium';
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  const finite=p=>p && [p.x,p.y,p.z].every(Number.isFinite);
  const dot=(a,b)=>a.x*b.x+a.y*b.y+a.z*b.z;
  const faces=[[0,3,2,1],[4,5,6,7],[0,1,5,4],[1,2,6,5],[2,3,7,6],[3,0,4,7]];
  function setSize(v){if(Object.hasOwn(sizes,v)){size=v;save('size',v);}}
  function setDetail(v){if(Object.hasOwn(levels,v)){detail=v;save('detail',v);}}
  function setOpacity(v){if(Number.isFinite(v))opacity=clamp(v,0,1);}
  function hide(canvas){if(canvas){canvas.hidden=true;views.delete(canvas);}}
  function plateauShapes(terrain,unit,projector) {
    if (!Array.isArray(terrain)) return [];
    let shapes=terrainMeshes.get(terrain);
    if (shapes) return shapes;
    shapes=terrain.map(p=>{
      const top=[[0,0],[1,0],[1,1],[0,1]].map(([ix,iz])=>({
        x:(ix?p.maxX:p.minX)/unit,z:(iz?p.maxZ:p.minZ)/unit,
        y:-(p.floor+ix*(p.gradeX || 0)+iz*(p.gradeZ || 0))/unit
      }));
      const bottom=top.map(v=>({...v,y:v.y-p.thickness/unit}));
      const lo=Math.min(...bottom.map(v=>v.y)),hi=Math.max(...top.map(v=>v.y));
      const color=Number.isInteger(p.color)?projector.terrainPaint(p):projector.ink.ground;
      const channels=[color>>16 & 255,color>>8 & 255,color & 255];
      const tint=(brightness,alpha)=>'rgba('+channels.map(v=>Math.min(255,Math.round(v*brightness+26))).join(',')+','+alpha+')';
      return {tint:tint(1.42,.59),edge:tint(2.05,.89),plateId:p.id,x:(p.minX+p.maxX)/(2*unit),z:(p.minZ+p.maxZ)/(2*unit),y:(lo+hi)/2,
        w:(p.maxX-p.minX)/unit,d:(p.maxZ-p.minZ)/unit,h:hi-lo,ground:true,
        graded:Boolean(p.gradeX || p.gradeZ),corners:[...bottom,...top]};
    });
    terrainMeshes.set(terrain,shapes);
    return shapes;
  }
  function corners(x0,x1,y0,y1,z0,z1) {
    return [y0,y1].flatMap(y=>[[x0,z0],[x1,z0],[x1,z1],[x0,z1]].map(([x,z])=>({x,y,z})));
  }
  // The projected volume bounds the terrain and portrait, independently of
  // the opaque opening at player height.
  function frameSilhouette(outline){
    const points=outline.slice().sort((a,b)=>a.x-b.x||a.y-b.y);
    function chain(points){
      const edge=[];
      for(const p of points){
        while(edge.length>1){
          const a=edge.at(-2),b=edge.at(-1);
          if((b.x-a.x)*(p.y-a.y)-(b.y-a.y)*(p.x-a.x)>0)break;
          edge.pop();
        }
        edge.push(p);
      }
      edge.pop();
      return edge;
    }
    return [...chain(points),...chain(points.reverse())];
  }
  function frameClearance(center,edge){
    if(edge.length<3)return 0;
    let radius=Infinity;
    for(let i=0;i<edge.length;i++){
      const a=edge[i],b=edge[(i+1)%edge.length],dx=b.x-a.x,dy=b.y-a.y;
      radius=Math.min(radius,Math.abs(dx*(center.y-a.y)-dy*(center.x-a.x))/Math.hypot(dx,dy));
    }
    return Math.max(0,radius-1);
  }
  function cut(polygon,axis,edge,side) {
    if(!polygon.length)return polygon;
    const result=[];
    let a=polygon.at(-1),da=side*(a[axis]-edge);
    for(const b of polygon){
      const db=side*(b[axis]-edge);
      if((da<0)!==(db<0)){
        const t=da/(da-db);
        result.push({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,z:a.z+(b.z-a.z)*t,
          u:a.u+(b.u-a.u)*t,v:a.v+(b.v-a.v)*t});
      }
      if(db>=0)result.push(b);
      a=b;da=db;
    }
    return result;
  }
  function line(ctx,points,color,width) {
    ctx.strokeStyle=color;ctx.lineWidth=width;ctx.beginPath();ctx.moveTo(points[0].x,points[0].y);
    for(let i=1;i<points.length;i++)ctx.lineTo(points[i].x,points[i].y);
    ctx.stroke();
  }
  function draw(canvas,snapshot,{anchor,viewport,actorColor,zoom=1,scale=1,rangeScale=1,terrain,
      unitsPerMetre=29,time=performance.now()}={}) {
    const primary=snapshot?.primary,b=snapshot?.cameraBasis,w=viewport?.width,h=viewport?.height;
    if(!canvas||!finite(primary)||!finite(b?.right)||!finite(b?.up)||!finite(b?.forward)||!w||!h){hide(canvas);return;}
    const ctx=canvas.getContext('2d');
    if(!ctx){hide(canvas);return;}
    let v=views.get(canvas);
    if(!v){v={layer:canvas.ownerDocument.createElement('canvas'),last:-Infinity};views.set(canvas,v);}
    const progress=clamp(-Math.log2(zoom)/3,0,1),ratio=clamp(sizes[size]*scale,.16,3.4);
    const azimuth=Math.atan2(b.right.z,-b.right.x);
    // right = (cos yaw,0,-sin yaw); the instrument remains horizontal even
    // when the lens passes a pole. A strafe never spins its horizontal axes.
    const F={x:Math.sin(azimuth),y:0,z:Math.cos(azimuth)},R={x:-F.z,y:0,z:F.x};
    const projector=snapshot.projector;
    if(!projector || !finite(b.eye)){hide(canvas);return;}
    const breadth=clamp(w/h*1.35,1,2.4);
    const f=h/(2*Math.tan(clamp(b.fov||48,2,175)*Math.PI/360));
    const worldEye={x:primary.x-b.eye.x/unitsPerMetre,y:primary.y-b.eye.y/unitsPerMetre,z:primary.z-b.eye.z/unitsPerMetre};
    const worldDepth=dot(worldEye,b.forward);
    let eye=b.eye,depth=worldDepth;
    let ex=w/2+f*dot(worldEye,b.right)/depth,ey=h/2-f*dot(worldEye,b.up)/depth;
    const pupil=depth<1.3 || !(ex>w*.04 && ex<w*.96 && ey>h*.04 && ey<h*.96);
    // An eye inside the Gravy (or a free camera facing away) cannot see
    // its rear attachment. A separate matching lens looks through it.
    if(pupil){
      depth=4;ex=w/2;ey=h/2;
      eye={x:(primary.x-b.forward.x*depth)*unitsPerMetre,y:(primary.y-b.forward.y*depth)*unitsPerMetre,z:(primary.z-b.forward.z*depth)*unitsPerMetre};
    }
    const margin=Math.max(4,Math.min(w,h)*.025),front=.11+.89*progress,back=-1;
    const offset=-.21*(1-progress),lo=-.39,hi=.49;
    const hull=corners(-breadth,breadth,lo,hi,back,front);
    function optical(point){
      const z=point.z+offset;
      const pos={x:R.x*point.x+F.x*z,y:point.y,z:R.z*point.x+F.z*z};
      return {x:dot(pos,b.right),y:dot(pos,b.up),z:dot(pos,b.forward)};
    }
    // Solve the four edges against each physical hull corner *before*
    // perspective divide. Every intermediate pitch and zoom has a finite fit.
    let limit=Infinity;
    for(const corner of hull){
      const q=optical(corner);
      for(const [space,slope] of [[w-margin-ex,f*q.x-(w/2-margin)*q.z],
          [ex-margin,-f*q.x-(w/2-margin)*q.z],[h-margin-ey,-f*q.y-(h/2-margin)*q.z],
          [ey-margin,f*q.y-(h/2-margin)*q.z],[.85,-q.z]]){
        if(slope>0)limit=Math.min(limit,space/slope);
      }
    }
    // Reserve room around a compact map in the play view. Pullback and
    // manual enlargement can still use the full available field of view.
    const magnification=limit*Math.min(1,ratio*(.6+.4*progress));
    let gain=depth*magnification;
    // At astronomical world zoom, move the dedicated lens along its real
    // avatar sightline. Equivalent triangles retain the exact image without
    // growing an avatar attachment to the size of the entire map.
    const maxPhysicalHalfDepth=3.5;
    if(gain>maxPhysicalHalfDepth){
      const factor=maxPhysicalHalfDepth/gain;
      eye={x:primary.x*unitsPerMetre*(1-factor)+eye.x*factor,
        y:primary.y*unitsPerMetre*(1-factor)+eye.y*factor,z:primary.z*unitsPerMetre*(1-factor)+eye.z*factor};
      gain=maxPhysicalHalfDepth;
    }
    projector.configure(primary,azimuth,unitsPerMetre,gain,breadth,front,back,offset);
    projector.aim(eye,b,w/h);
    function projectWorld(p){
      const delta={x:p.x-eye.x,y:p.y-eye.y,z:p.z-eye.z},dz=dot(delta,b.forward);
      if(dz<=0)return null;
      return {x:w/2+f*dot(delta,b.right)/dz,y:h/2-f*dot(delta,b.up)/dz,depth:dz};
    }
    let dockOffset=0;
    function screen(p){
      const point=projectWorld(projector.localPoint(p));
      return {...point,y:point.y+dockOffset,u:p.u,v:p.v};
    }
    // Center the avatar and the observed world together in the physical
    // housing. Uniform scale preserves angles on the horizontal map.
    const mapCenter=(back+front)/2,mapScale=(front-back)/2;
    const ring=y=>[[-breadth,back],[breadth,back],[breadth,front],[-breadth,front]].map(([x,z])=>screen({x,y,z}));
    const datum=ring(0),volume=[...ring(lo),...ring(hi)];
    const minY=points=>Math.min(...points.map(p=>p.y));
    const maxY=points=>Math.max(...points.map(p=>p.y));
    // Dock the player-height aperture to the screen. When looking up, allow
    // the underside to project below that aperture, all the way to the edge.
    const undersideRoom=(maxY(volume)-maxY(datum))*clamp(b.forward.y*4,0,1);
    const dock=h-2-undersideRoom;
    dockOffset=dock-maxY(datum);
    // At grazing incidence the datum collapses to a line. Keep space for
    // the sphere and its terrain above the physical edge of the display.
    dockOffset-=Math.max(0,screen({x:0,y:0,z:mapCenter}).y-(h-Math.min(32,h*.08)));
    const hand=screen({x:0,y:0,z:mapCenter});
    const aperture={
      left:Math.max(1,Math.min(...datum.map(p=>p.x))),
      right:Math.min(w-1,Math.max(...datum.map(p=>p.x))),
      top:Math.max(1,Math.min(dock-3,minY(datum)+dockOffset)),
      bottom:dock
    };
    const frame=[{x:aperture.left,y:aperture.top},{x:aperture.right,y:aperture.top},
      {x:aperture.right,y:dock},{x:aperture.left,y:dock}];
    const outline=volume.map(p=>({...p,y:p.y+dockOffset}));
    const railLeft=aperture.left,railRight=aperture.right;
    const backDepth=datum[0].depth+datum[1].depth,frontDepth=datum[2].depth+datum[3].depth;
    const nearEnd=backDepth<frontDepth?datum[0]:datum[3];
    const nearY=nearEnd.y+dockOffset<(aperture.top+dock)/2?aperture.top:dock;
    const bodyRadius=anchor?.radius??0;
    const showBody=bodyRadius>3 && !pupil && Number.isFinite(anchor?.x+anchor?.y);
    const points=[...outline,...frame,{x:railRight,y:h}];if(showBody)points.push({x:anchor.x-bodyRadius*1.3,y:anchor.y-bodyRadius*1.3},
      {x:anchor.x+bodyRadius*1.3,y:anchor.y+bodyRadius*1.3});
    const left=clamp(Math.floor(Math.min(...points.map(p=>p.x)))-3,0,w-1);
    const top=clamp(Math.floor(Math.min(...points.map(p=>p.y)))-3,0,h-1);
    const width=Math.max(1,Math.min(w,Math.ceil(Math.max(...points.map(p=>p.x)))+3)-left);
    const height=Math.max(1,Math.min(h,Math.ceil(Math.max(...points.map(p=>p.y)))+3)-top);
    const range=(7*5**progress)/(Math.max(ratio,1)*rangeScale);
    const deviceDensity=canvas.ownerDocument.defaultView.devicePixelRatio||1;
    const projectedBall=16/unitsPerMetre/range*mapScale*magnification*f/(1+magnification*optical({x:0,y:0,z:mapCenter}).z);
    const silhouette=frameSilhouette(outline),clearance=frameClearance(hand,silhouette);
    // Keep the rolling portrait readable on a low-detail map. Scale it back
    // with a small housing and leave the surrounding terrain visible.
    const ballRadius=Math.max(0,Math.min(clearance,h-hand.y-1,hand.y-1,Math.max(projectedBall,Math.min(clearance*.28,28/deviceDensity))));
    const quality=levels[detail],full=detail==='full',cap=Math.min(quality.cap,Math.max(w,h));
    // Spend the terrain raster on its projected volume. The gap between the
    // main body and the dock can span half a portrait screen.
    const rasterLeft=clamp(Math.floor(Math.min(...outline.map(p=>p.x)))-2,left,left+width-1);
    const rasterTop=clamp(Math.floor(minY(outline))-2,top,top+height-1);
    const rasterW=Math.max(1,Math.min(left+width,Math.ceil(Math.max(...outline.map(p=>p.x)))+2)-rasterLeft);
    const rasterH=Math.max(1,Math.min(top+height,Math.ceil(maxY(outline))+2)-rasterTop);
    const density=Math.min(quality.density,cap/Math.max(rasterW,rasterH));
    const layerW=Math.max(1,Math.round(rasterW*density)),layerH=Math.max(1,Math.round(rasterH*density));
    const state=[primary.x,primary.y,primary.z,primary.yaw,actorColor,b.right.x,b.right.y,b.right.z,b.up.x,b.up.y,b.up.z,
      b.forward.x,b.forward.y,b.forward.z,b.fov,w,h,deviceDensity,ex,ey,bodyRadius,range,ratio,opacity,detail,zoom,snapshot.secondary?.x,snapshot.secondary?.y,snapshot.secondary?.z];
    const changed=!v.state || state.some((value,i)=>value!==v.state[i]);
    // Geometry and screens can move under a stationary camera; refresh those
    // samples on a bounded cadence. Focus, look and sizing stay immediate.
    if(!changed && time-v.last<quality.refresh)return;
    v.state=state;v.last=time;canvas.hidden=false;canvas.dataset.size=size;
    canvas.style.width=width+'px';canvas.style.height=height+'px';canvas.style.transform='translate('+left+'px,'+top+'px)';
    // The terrain has its own raster budget. Give the authored 64-texel
    // portrait enough display pixels even on a dense phone screen.
    const dp=Math.min(deviceDensity,Math.max(1.5,28/Math.max(1,ballRadius)));
    const outW=Math.max(1,Math.round(width*dp)),outH=Math.max(1,Math.round(height*dp));
    if(canvas.width!==outW||canvas.height!==outH){canvas.width=outW;canvas.height=outH;}
    if(v.layer.width!==layerW||v.layer.height!==layerH){v.layer.width=layerW;v.layer.height=layerH;}
    const paint=v.layer.getContext('2d'),dx=layerW/rasterW,dy=layerH/rasterH;
    paint.setTransform(dx,0,0,dy,-rasterLeft*dx,-rasterTop*dy);paint.clearRect(rasterLeft,rasterTop,rasterW,rasterH);
    const angle=Math.abs(b.forward.y),alpha=opacity*(.82+.18*angle);
    function local(point) {
      const x=point.x-primary.x,z=point.z-primary.z;
      return {x:(x*R.x+z*R.z)*mapScale/range,y:(point.y-primary.y)*mapScale/range,
        z:mapCenter+(x*F.x+z*F.z)*mapScale/range,u:point.u??0,v:point.v??0};
    }
    // Looking up reveals the underside of the forward half; a pulled-back
    // overview already includes that half from every angle.
    const visibleFront=mapCenter+Math.max(progress,clamp(b.forward.y*2,0,1))*mapScale;
    const planes=[['x',-breadth,1],['x',breadth,-1],['y',lo,1],['y',hi,-1],['z',back,1],['z',visibleFront,-1]];
    const scene=[];let rearFaces=0;
    function primitive(vertices,color,edge,texture,lines=false,material){
      let cropped=vertices;
      for(const [axis,val,side] of planes){
        if(cropped.every(a=>(a[axis]-val)*side>=0))continue;
        if(cropped.every(a=>(a[axis]-val)*side<0))return;
        if(lines){
          const [a,b]=cropped,t=(val-a[axis])/(b[axis]-a[axis]);
          const point={x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,z:a.z+(b.z-a.z)*t,u:0,v:0};
          cropped=(a[axis]-val)*side<0?[point,b]:[a,point];continue;
        }
        cropped=cut(cropped,axis,val,side);
        if(cropped.length<3)return;
      }
      const points=cropped.map(screen);
      if(material && !lines && material.side!==2){
        const [a,b,c]=points,area=(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
        if(material.side===0 ? area>=0 : area<=0)return;
      }
      if(cropped.some(q=>q.z<mapCenter-.001))rearFaces++;
      scene.push({points,color,edge,texture,lines,opacity:material?.opacity??1,depth:points.reduce((a,p)=>a+p.depth,0)/points.length});
    }
    function inVolume(s){
      const c=local(s),ww=s.w*mapScale/(2*range),hh=s.h*mapScale/(2*range),dd=s.d*mapScale/(2*range);
      const horizontal=Math.abs(R.x)*ww+Math.abs(R.z)*dd,depth=Math.abs(F.x)*ww+Math.abs(F.z)*dd;
      return Math.abs(c.x)<=breadth+horizontal && c.y+hh>=lo && c.y-hh<=hi && c.z+depth>=back && c.z-depth<=visibleFront;
    }
    const shapes=plateauShapes(terrain,unitsPerMetre,projector),plateIds=new Set(shapes.map(s=>s.plateId));
    const seen=[...shapes,...(snapshot.solids??[]).filter(s=>!s.plateId || !plateIds.has(s.plateId))].filter(s=>finite(s)&&inVolume(s));
    seen.sort((a,b)=>Math.hypot(a.x-primary.x,a.y-primary.y,a.z-primary.z)-Math.hypot(b.x-primary.x,b.y-primary.y,b.z-primary.z));
    let triangles=0,models=0,drawn=0;
    for(const s of seen){
      if(models<quality.models && s.cabinetRoot && snapshot.cabinetHologram && triangles<quality.primitives){
        const model=snapshot.cabinetHologram(s.cabinetRoot,unitsPerMetre);
        if(triangles+model.cost<=quality.primitives){
          triangles+=model.cost;models++;
          for(const part of model.parts){
            if(!part.visible)continue;
            const verts=part.vertices.map(local),{step,indices}=part;
            const material=part.mesh.material;
            const texture=part.mesh.userData.hologramSource?.()??(material.map??material.uniforms?.surfaceMap?.value)?.image;
            for(let i=0;i<indices.length;i+=step){
              const points=[verts[indices[i]],verts[indices[i+1]]];
              if(step===3)points.push(verts[indices[i+2]]);
              primitive(points,part.paint[i/step]??part.base,null,texture&&step===3?{image:texture,paint:model.textureTriangle}:null,step===2,material);
            }
          }
          continue;
        }
      }
      if(++drawn>quality.solids)break;
      const pts=(s.corners??corners(s.x-s.w/2,s.x+s.w/2,s.y-s.h/2,s.y+s.h/2,s.z-s.d/2,s.z+s.d/2)).map(local);
      const edge=s.cabinetRoot?.userData.enamelAccent;
      const outline=Number.isInteger(edge)?'#'+edge.toString(16).padStart(6,'0'):null;
      for(const face of faces)primitive(face.map(i=>pts[i]),s.tint??(s.cabinet?projector.ink.cabinet:projector.ink.block),s.edge??(s.selected?projector.ink.selected:outline??projector.ink.edge));
    }
    scene.sort((a,b)=>b.depth-a.depth);
    paint.lineJoin='round';
    for(const item of scene){
      const {points,color,edge,texture,lines}=item;
      paint.globalAlpha=item.opacity;
      if(lines){line(paint,points,color,.85);continue;}
      paint.beginPath();paint.moveTo(points[0].x,points[0].y);for(const p of points.slice(1))paint.lineTo(p.x,p.y);paint.closePath();
      const tw=texture && (texture.image.videoWidth || texture.image.width),th=texture && (texture.image.videoHeight || texture.image.height);
      if(tw && th){
        const tex=points.map(p=>({...p,u:p.u*tw,v:(1-p.v)*th}));
        for(let j=1;j<tex.length-1;j++)texture.paint(paint,texture.image,tex[0],tex[j],tex[j+1]);
      }else {paint.fillStyle=color;paint.fill();}
      if(edge){paint.strokeStyle=edge;paint.lineWidth=full?1:Math.max(1,1/dx*.56);paint.stroke();}
    }
    const secondary=snapshot.secondary;
    if(finite(secondary)){
      const p=local(secondary);
      if(planes.every(([axis,edge,side])=>(p[axis]-edge)*side>=0)){
        const at=screen(p);paint.fillStyle=projector.ink.observer;paint.fillRect(at.x-2/dx,at.y-2/dy,4/dx,4/dy);
      }
    }
    paint.globalAlpha=1;
    const sx=outW/width,sy=outH/height;
    ctx.setTransform(sx,0,0,sy,-left*sx,-top*sy);ctx.clearRect(left,top,width,height);
    if(showBody){
      ctx.globalAlpha=.66;ctx.strokeStyle=projector.ink.body;ctx.lineWidth=1.25;
      ctx.beginPath();
      for(let i=0;i<8;i++){
        const a=i*Math.PI/4,half=.11;
        ctx.moveTo(anchor.x+bodyRadius*Math.cos(a-half),anchor.y+bodyRadius*Math.sin(a-half));
        ctx.lineTo(anchor.x+bodyRadius*Math.cos(a+half),anchor.y+bodyRadius*Math.sin(a+half));
      }
      ctx.stroke();
    }
    // The world and its residual fragments end at this aperture. The
    // transparent terrain is composited separately and can cross every edge.
    ctx.globalAlpha=1;ctx.fillStyle=projector.casing.base;
    ctx.fillRect(railLeft,aperture.top,railRight-railLeft,dock-aperture.top);
    const rail=(a,b)=>{
      line(ctx,[a,b],projector.casing.wall,3);
      line(ctx,[a,b],projector.casing.lip,1);
    };
    for(let i=0;i<frame.length;i++)rail(frame[i],frame[(i+1)%frame.length]);
    const notch=Math.min(8,(dock-aperture.top)/3,(railRight-railLeft)/8);
    for(const edge of frame){
      const inwardX=edge.x===railLeft?1:-1,inwardY=edge.y===dock?-1:1;
      line(ctx,[{x:edge.x+inwardX*notch,y:edge.y},edge,{x:edge.x,y:edge.y+inwardY*notch}],projector.ink.body,1.5);
    }
    if(undersideRoom>1){
      for(const x of [railLeft,railRight])rail({x,y:dock},{x,y:h});
      rail({x:railLeft,y:h-1},{x:railRight,y:h-1});
    }
    ctx.imageSmoothingEnabled=detail!=='low';ctx.globalAlpha=alpha;ctx.drawImage(v.layer,rasterLeft,rasterTop,rasterW,rasterH);
    ctx.globalAlpha=1;
    if(ballRadius>.32)globalThis.drawGravyAvatar?.(ctx,hand.x,hand.y,ballRadius,b,primary,actorColor);
    rail({x:railLeft,y:nearY},{x:railRight,y:nearY});
    v.placement={x:hand.x,y:hand.y,radius:Math.max(ballRadius+4,Math.min(width,height)/2),ballRadius,progress,range,width,height,
      aperture,nearRimY:nearY,inverted:b.up.y<0,planeY:primary.y,detail,opacity,physicalScale:gain,pupil,rearFaces,opticalPitch:Math.asin(clamp(b.forward.y,-1,1)),
      lockPoint:{...screen(projector.socket.position),radius:Math.max(4,.057*magnification*f)},angleOpacity:alpha,modelCount:models,modelPrimitives:triangles,
      rasterWidth:layerW,rasterHeight:layerH,frame:frame.map(q=>[q.x,q.y]),
      hitRegion:'polygon('+frame.map(p=>p.x.toFixed(2)+'px '+p.y.toFixed(2)+'px').join(',')+')'};
  }
  function placement(canvas){return !canvas?.hidden && views.get(canvas)?.placement || null;}
  return Object.freeze({draw,hide,placement,setSize,setOpacity,setDetail,get size(){return size;},get opacity(){return opacity;},get detail(){return detail;}});
})();
