// The blind spot carries a horizontal projector at the avatar's elevation.
// Both world renderers supply the same optical basis and observed geometry.
globalThis.ObservationMap=(()=>{
  const locusText=globalThis.MAXLocusText?.reading??{
    width:(ctx,text)=>ctx.measureText(text).width,
    stroke:(ctx,...args)=>ctx.strokeText(...args),
    fill:(ctx,...args)=>ctx.fillText(...args)
  };
  const views=new WeakMap(),terrainMeshes=new WeakMap();
  const sizes={small:.48,medium:1,large:1.35};
  const saved=key=>{try{return localStorage.getItem('max.observation-map.'+key);}catch{return null;}};
  const save=(key,value)=>{try{localStorage.setItem('max.observation-map.'+key,value);}catch{}};
  const levels={
    low:{cap:216,density:1,perMesh:96,primitives:1800,solids:150,refresh:100},
    medium:{cap:960,density:1,perMesh:192,primitives:4800,solids:300,refresh:80},
    full:{cap:1500,density:1.35,perMesh:18000,primitives:18000,solids:500,refresh:65}
  };
  let size=saved('size'),detail=saved('detail'),opacity=.58;
  if(!Object.hasOwn(levels,detail))detail='medium';
  if(!Object.hasOwn(sizes,size))size='medium';
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  const overviewRatio=scale=>clamp(sizes[size]*scale,.16,3.4);
  const finite=p=>p && [p.x,p.y,p.z].every(Number.isFinite);
  const dot=(a,b)=>a.x*b.x+a.y*b.y+a.z*b.z;
  const faces=[[0,3,2,1],[4,5,6,7],[0,1,5,4],[1,2,6,5],[2,3,7,6],[3,0,4,7]];
  function setSize(v){if(Object.hasOwn(sizes,v)){size=v;save('size',v);}}
  function setDetail(v){if(Object.hasOwn(levels,v)){detail=v;save('detail',v);}}
  function setOpacity(v){if(Number.isFinite(v))opacity=clamp(v,0,1);}
  function hide(canvas){if(canvas){canvas.hidden=true;views.delete(canvas);}}
  // Contiguous ranges keep the authored tie order for translucent surfaces.
  // Test the parent in the same map volume as its plates, independently of
  // the main camera. Branches containing drifting plates remain traversable.
  function surveyBranch(shapes,begin,end){
    if(end-begin<=12)return {begin,end};
    const mid=begin+Math.floor((end-begin)/2);
    const children=[surveyBranch(shapes,begin,mid),surveyBranch(shapes,mid,end)];
    let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity,z0=Infinity,z1=-Infinity,moving=false;
    function include(s){
      x0=Math.min(x0,s.x-s.w/2);x1=Math.max(x1,s.x+s.w/2);
      y0=Math.min(y0,s.y-s.h/2);y1=Math.max(y1,s.y+s.h/2);
      z0=Math.min(z0,s.z-s.d/2);z1=Math.max(z1,s.z+s.d/2);
      moving||=s.moving;
    }
    for(const child of children){
      if(child.children)include(child);
      else for(let i=child.begin;i<child.end;i++)include(shapes[i]);
    }
    // Round aggregate bounds outwards. The exact plate test still owns
    // inclusivity at the survey edge.
    const pad=16*Number.EPSILON*Math.max(1,Math.abs(x0),Math.abs(x1),Math.abs(y0),Math.abs(y1),Math.abs(z0),Math.abs(z1));
    return {children,moving:moving||!Number.isFinite(pad),x:(x0+x1)/2,y:(y0+y1)/2,z:(z0+z1)/2,
      w:x1-x0+pad,h:y1-y0+pad,d:z1-z0+pad};
  }
  function surveyTerrain(mesh,intersects){
    const plates=[];
    let plateTests=0,branchTests=0;
    function visit(node){
      if(node.children){
        if(!node.moving){branchTests++;if(!intersects(node))return;}
        for(const child of node.children)visit(child);
      }else{
        for(let i=node.begin;i<node.end;i++){
          plateTests++;
          if(intersects(mesh.shapes[i]))plates.push(mesh.shapes[i]);
        }
      }
    }
    visit(mesh.root);
    return {plates,plateTests,branchTests};
  }
  const emptySurvey={shapes:[],byId:new Map(),root:{begin:0,end:0}};
  function plateauShapes(terrain,unit,projector,preview) {
    if (!Array.isArray(terrain)) return emptySurvey;
    let cached=terrainMeshes.get(terrain);
    if(cached && cached.unit===unit && cached.residentCount===terrain.length && cached.preview===preview){
      for(const {plate,shape} of cached.moving){
        const x=(plate.minX+plate.maxX)/(2*unit),z=(plate.minZ+plate.maxZ)/(2*unit);
        const dx=x-shape.x,dz=z-shape.z;
        if(!dx&&!dz)continue;
        for(const corner of shape.corners){corner.x+=dx;corner.z+=dz;}
        shape.x=x;shape.z=z;
      }
      return cached;
    }
    const moving=[];
    const all=preview?.length?terrain.concat(preview.flatMap(batch=>batch.plates)):terrain;
    // Workshop plates can be collision supports beneath hollow or rotated meshes.
    // Their visible geometry comes from the staged workshop model.
    const shapes=all.filter(p=>!p.workshop).map(p=>{
      const top=p.corners?.length===4?p.corners.map(([x,z])=>({
        x:x/unit,z:z/unit,y:-(p.floor+(p.gradeX||0)*(x-p.minX)/(p.maxX-p.minX||1)
          +(p.gradeZ||0)*(z-p.minZ)/(p.maxZ-p.minZ||1))/unit
      })):[[0,0],[1,0],[1,1],[0,1]].map(([ix,iz])=>({
        x:(ix?p.maxX:p.minX)/unit,z:(iz?p.maxZ:p.minZ)/unit,
        y:-(p.floor+ix*(p.gradeX || 0)+iz*(p.gradeZ || 0))/unit
      }));
      const bottom=top.map(v=>({...v,y:v.y-p.thickness/unit}));
      const lo=Math.min(...bottom.map(v=>v.y)),hi=Math.max(...top.map(v=>v.y));
      const color=Number.isInteger(p.color)?projector.terrainPaint(p):projector.ink.ground;
      const channels=[color>>16 & 255,color>>8 & 255,color & 255];
      const tint=(brightness,alpha)=>'rgba('+channels.map(v=>Math.min(255,Math.round(v*brightness+26))).join(',')+','+alpha+')';
      const shape={moving:Boolean(p.drifting),spiral:p.region==='spiral-boards',tint:tint(1.42,.59),edge:tint(2.05,.89),plateId:p.id,x:(p.minX+p.maxX)/(2*unit),z:(p.minZ+p.maxZ)/(2*unit),y:(lo+hi)/2,
        w:(p.maxX-p.minX)/unit,d:(p.maxZ-p.minZ)/unit,h:hi-lo,ground:true,
        graded:Boolean(p.gradeX || p.gradeZ),corners:[...bottom,...top]};
      if(p.drifting)moving.push({plate:p,shape});
      return shape;
    });
    const byId=new Map();
    for(const shape of shapes)if(!byId.has(shape.plateId))byId.set(shape.plateId,shape);
    cached={shapes,moving,byId,root:surveyBranch(shapes,0,shapes.length),unit,preview,residentCount:terrain.length};
    terrainMeshes.set(terrain,cached);
    return cached;
  }
  function corners(x0,x1,y0,y1,z0,z1) {
    return [y0,y1].flatMap(y=>[[x0,z0],[x1,z0],[x1,z1],[x0,z1]].map(([x,z])=>({x,y,z})));
  }
  // A projected convex hull bounds the terrain raster and the input rim.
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
  function drawHousing(canvas,snapshot,{anchor,viewport,actorColor,hidePortrait=false,plainTint=false,zoom=1,scale=1,magnification=1,pan=null,terrain,landmark,view,freeCamera=false,overviewProgress,visionPlacement='auto',
      unitsPerMetre=29,time=performance.now(),readSolids,terrainPreview}={}) {
    const primary=snapshot?.primary,b=snapshot?.cameraBasis,w=viewport?.width,h=viewport?.height;
    const follow=['follow','close','wide'].includes(view);
    if(!canvas||!finite(primary)||!finite(b?.right)||!finite(b?.up)||!finite(b?.forward)||!w||!h ||
      view==='first' || (follow && zoom>=5)){hide(canvas);return;}
    const ctx=canvas.getContext('2d');
    if(!ctx){hide(canvas);return;}
    let v=views.get(canvas);
    if(!v){v={layer:canvas.ownerDocument.createElement('canvas'),last:-Infinity};views.set(canvas,v);}
    const nearMap=follow?clamp((5-zoom)/2,0,1):1;
    const projector=snapshot.projector;
    if(!projector || !finite(b.eye)){hide(canvas);return;}
    const yaw=primary.yaw,forward={x:Math.sin(yaw),y:0,z:Math.cos(yaw)};
    const f=h/(2*Math.tan(clamp(b.fov||48,2,175)*Math.PI/360));
    const ratio=overviewRatio(scale);
    const wall=snapshot.visionRadius??10000/unitsPerMetre;
    // Before parity the rear image is a miniature. At parity every metre
    // shares the main lens and the front edge passes through the body.
    const worldScale=freeCamera?1:Math.min(1,.25/zoom);
    const progress=freeCamera?1:clamp(overviewProgress??((.25/zoom-1)/9),0,1);
    const t=progress;
    const coverage=follow?Math.max(1,overviewProgress||1):1;
    const opticalScale=Math.min(coverage,4);
    const nearBreadth=clamp(w/h*1.35,.6,2.4);
    const phone=canvas.ownerDocument.defaultView.matchMedia('(pointer:coarse) and (max-width:600px), (pointer:coarse) and (max-height:600px)').matches;
    let nearRange=7*ratio;
    if(phone && follow){
      // Each renderer frames a phone differently. Calibrate to the level
      // follow rail so turning or banking cannot rescale the survey.
      const dx=primary.x-b.eye.x/unitsPerMetre,dy=primary.y-b.eye.y/unitsPerMetre,dz=primary.z-b.eye.z/unitsPerMetre;
      const calibrated=Number.isFinite(b.levelFollowDepth);
      const startDepth=calibrated?b.levelFollowDepth/unitsPerMetre*(zoom>1?(5-zoom)/4:1):
        (dx*b.forward.x+dy*b.forward.y+dz*b.forward.z)*zoom;
      const span=w*(w<h?.53:.46)*ratio,along=calibrated?1:dot(forward,b.forward);
      const divisor=2*f*nearBreadth+span*Math.max(0,along);
      if(startDepth>0)nearRange=4*span*startDepth/divisor;
    }
    const housingRange=nearRange+(.27*wall*ratio-nearRange)*t;
    const mapZoom=Number.isFinite(magnification) && magnification>0?magnification:1;
    const range=housingRange*coverage/mapZoom;
    const authoredBreadth=(1-t)*nearBreadth+t*(.48/.27);
    let breadth=authoredBreadth,back=-1,panBack=-1;
    const gain=housingRange*worldScale*opticalScale*nearMap,front=t;
    // The complete map sits below and behind the avatar's actual view.
    // Its portrait, terrain, socket and rails share one physical transform.
    const centered=freeCamera?0:visionPlacement==='aligned'?t:visionPlacement==='auto'?clamp((coverage-1)/3,0,1):0;
    const offset=-t*(1+.02*wall/housingRange)*(1-centered);
    const drop=-t*.06*wall*opticalScale*(1-centered);
    const lo=-.39,hi=.49;
    const base={...primary,y:primary.y+drop};
    projector.configure(base,yaw,unitsPerMetre,gain,breadth,front,back,offset);
    const eye=b.eye;
    const pupil=follow && zoom>2;
    projector.aim(eye,b,w/h);
    const deck=follow && t<1?projector.visibleDeck?.(snapshot.rearDeck):null;
    if(deck && deck.rear<front){
      // The old optical rail provides a gradual reveal before the physical
      // rim even enters the screen. Once the deck is in view, match its extent
      // without stretching a metre of hologram geometry or the portrait.
      const opening=clamp(deck.area/.03,0,1);
      const blend=opening*opening*(3-2*opening)*(1-t*t*(3-2*t));
      // A deliberately smaller housing stays inside the physical backing.
      // Larger housings are limited by the viewport and by the deck itself.
      const chosenSize=sizes[size]*Math.min(1,scale);
      const deckLimit=wall/gain;
      breadth+=(Math.min(deckLimit,deck.halfWidth*chosenSize)-breadth)*blend;
      back+=(Math.max(-deckLimit-offset,deck.rear*chosenSize)-back)*blend;
      panBack+=(deck.centerRear*Math.min(1,chosenSize)-panBack)*blend;
      projector.socket.position.x+=(deck.rightAtMiddle*.84*Math.min(1,chosenSize)-projector.socket.position.x)*blend;
      projector.socket.position.z=(front+panBack)/2;
    }
    // The entire hologram uses the same affine transform. Compose the mount
    // and optical basis once, before clipping thousands of source vertices.
    const origin=projector.localPoint({x:0,y:0,z:0});
    const relative={x:origin.x-eye.x,y:origin.y-eye.y,z:origin.z-eye.z};
    const mount=projector.surveyAxes,opticalUnit=gain*unitsPerMetre;
    function cameraRow(axis){
      return [dot(mount.right,axis)*opticalUnit,dot(mount.up,axis)*opticalUnit,
        dot(mount.forward,axis)*opticalUnit,dot(relative,axis)];
    }
    const mx=cameraRow(b.right),my=cameraRow(b.up),mz=cameraRow(b.forward);
    function cameraPoint(p){
      return {x:mx[0]*p.x+mx[1]*p.y+mx[2]*p.z+mx[3],y:my[0]*p.x+my[1]*p.y+my[2]*p.z+my[3],
        z:mz[0]*p.x+mz[1]*p.y+mz[2]*p.z+mz[3],u:p.u??0,v:p.v??0};
    }
    const near=1;
    const screen=q=>({x:w/2+f*q.x/q.z,y:h/2-f*q.y/q.z,depth:q.z,u:q.u,v:q.v});
    function project(vertices){
      const projected=new Array(vertices.length);
      for(let i=0;i<vertices.length;i++){
        const vertex=vertices[i],q=vertex.camera??=cameraPoint(vertex);
        if(q.z<near){
          const view=vertices.map(p=>p.camera??=cameraPoint(p));
          return cut(view,'z',near,1).map(p=>p.display??=screen(p));
        }
        projected[i]=q.display??=screen(q);
      }
      return projected;
    }
    // The housing stays on its physical mount. Move survey coordinates
    // behind its fixed glass to carry the ball from the front to the rear lip.
    const centerEye=cameraPoint({x:0,y:0,z:0});
    const ring=y=>[[-breadth,back],[breadth,back],[breadth,front],[-breadth,front]].map(([x,z])=>({x,y,z}));
    let railY=projector.socket.position.y;
    if(follow && zoom>1){
      // As the lens leaves the eye, lower the front lip only as far as the
      // bottom of the frame. Its ordinary mount takes over once in view.
      const lip=cameraPoint({x:0,y:0,z:front}),above=cameraPoint({x:0,y:1,z:front});
      const target=(h/2-(h-nearMap*h*.04))/f;
      const slope=above.y-lip.y-target*(above.z-lip.z);
      if(lip.z>=near && slope>1e-5){
        const limit=(target*lip.z-lip.y)/slope;
        railY=Math.max(railY,Math.min(0,limit));
        projector.socket.position.y=railY;
      }
    }
    // Pan is the fraction of the projected rail, measured by the pointer.
    // Convert through the two clip depths before moving survey coordinates.
    const panStops=[front,panBack].map(z=>cameraPoint({x:0,y:railY,z}));
    const visibleStops=panStops.every(q=>q.z>=near);
    const [head,tail]=panStops;
    const requestedPan=Number.isFinite(pan)?clamp(pan,0,1):null;
    const neutral=front>panBack?clamp(front/(front-panBack),0,1):0;
    const worldPan=requestedPan===null?neutral:visibleStops?
      requestedPan*head.z/((1-requestedPan)*tail.z+requestedPan*head.z):requestedPan;
    const ballZ=requestedPan===null?0:front-worldPan*(front-panBack);
    const visiblePan=requestedPan??(visibleStops?neutral*tail.z/((1-neutral)*head.z+neutral*tail.z):neutral);
    // A shallow bevel gives the frame depth when the datum is edge-on.
    const rimHeight=.026*(1+front),lower=ring(railY-rimHeight),upper=ring(railY);
    const datum=projector.localPoint(upper[0]),normalPoint=projector.localPoint({...upper[0],y:railY+1});
    const up={x:normalPoint.x-datum.x,y:normalPoint.y-datum.y,z:normalPoint.z-datum.z};
    const deckHeight=((eye.x-datum.x)*up.x+(eye.y-datum.y)*up.y+(eye.z-datum.z)*up.z)/Math.hypot(up.x,up.y,up.z);
    const hull=corners(-breadth,breadth,lo,hi,back,front);
    const projectedHull=faces.flatMap(face=>project(face.map(i=>hull[i])));
    if(!projectedHull.length){hide(canvas);return;}
    const minY=points=>Math.min(...points.map(p=>p.y));
    const maxY=points=>Math.max(...points.map(p=>p.y));
    const clampPoint=q=>({x:clamp(q.x,0,w),y:clamp(q.y,0,h)});
    const outline=frameSilhouette(projectedHull);
    const glass=project(upper);
    // A cabinet standing above the deck can project beyond its front lip.
    // In the closed map the glass seals the void. Its 3D relief aperture
    // includes the volume above that glass across the same physical footprint.
    const reliefHull=corners(-breadth,breadth,Math.min(hi,railY),hi,back,front);
    const relief=frameSilhouette(faces.flatMap(face=>project(face.map(i=>reliefHull[i]))));
    const sides=lower.map((p,i)=>project([p,lower[(i+1)%4],upper[(i+1)%4],upper[i]]))
      .filter(edge=>edge.length>=3)
      .sort((a,b)=>b.reduce((n,p)=>n+p.depth,0)/b.length-a.reduce((n,p)=>n+p.depth,0)/a.length);
    // Close to the eye, the physical casing extends well below the
    // volume surveyed by the map. The display backing must include both.
    const points=[...outline,...glass,...sides.flat()];
    if(Math.max(...points.map(p=>p.x))<0 || Math.min(...points.map(p=>p.x))>w || maxY(points)<0 || minY(points)>h){
      hide(canvas);return;
    }
    const deviceDensity=canvas.ownerDocument.defaultView.devicePixelRatio||1;
    // Above 1x the follow lens travels to the eye on a different part of
    // its rail. Cancel its actual travel when projecting the map portrait.
    const portraitScale=follow && zoom>1 ? .25*(5/zoom-1)/4 : worldScale;
    const projectedBall=centerEye.z>=near?16*portraitScale*opticalScale/coverage*f/centerEye.z:0;
    const radiusCap=Math.min(w,h)*.075;
    const portraitBounds=phone && deck?corners(-authoredBreadth,authoredBreadth,lo,hi,-1,front):null;
    const portraitOutline=portraitBounds?faces.flatMap(face=>project(face.map(i=>portraitBounds[i]))):outline;
    const mapSpan=Math.min(w,Math.max(...portraitOutline.map(p=>p.x))-Math.min(...portraitOutline.map(p=>p.x)));
    const portraitRadius=phone?Math.min(15,mapSpan*.044):Math.min(13,mapSpan*.025);
    const ballRadius=projectedBall>0?nearMap*Math.min(radiusCap,Math.max(projectedBall,portraitRadius))*mapZoom:0;
    const bodyRadius=anchor?.radius??0;
    // Both bodies stand on the same deck. Lower the miniature by the
    // difference in their projected radii; their centers meet at parity.
    const heightFraction=follow && bodyRadius>0?Math.min(1,ballRadius/bodyRadius):1;
    const portraitEye=heightFraction===1?centerEye:cameraPoint({x:0,y:railY*(1-heightFraction),z:0});
    let hand=portraitEye.z>=near?screen(portraitEye):null;
    if(hand && ballZ!==0){
      const datum=cameraPoint({x:0,y:railY,z:0}),moved=cameraPoint({x:0,y:railY,z:ballZ});
      if(datum.z<near || moved.z<near)hand=null;
      else{
        const start=screen(datum),end=screen(moved);
        hand={x:hand.x+end.x-start.x,y:hand.y+end.y-start.y};
      }
    }
    const paintPortrait=hand && ballRadius>.32 && hand.x+ballRadius>0 && hand.x-ballRadius<w &&
      hand.y+ballRadius>0 && hand.y-ballRadius<h && (!hidePortrait || visionPlacement==='auto' && coverage>=4);
    const bodyOutline=.66*clamp((bodyRadius-3)/2,0,1)*(follow?clamp(2-zoom,0,1):1);
    const showBody=!freeCamera && bodyOutline>0 && Number.isFinite(anchor?.x+anchor?.y);
    if(paintPortrait)points.push({x:hand.x-ballRadius,y:hand.y-ballRadius},{x:hand.x+ballRadius,y:hand.y+ballRadius});
    if(showBody)points.push({x:anchor.x-bodyRadius-2,y:anchor.y-bodyRadius-2},{x:anchor.x+bodyRadius+2,y:anchor.y+bodyRadius+2});
    const left=clamp(Math.floor(Math.min(...points.map(p=>p.x)))-3,0,w-1);
    const top=clamp(Math.floor(minY(points))-3,0,h-1);
    const width=Math.max(1,clamp(Math.ceil(Math.max(...points.map(p=>p.x)))+3,left+1,w)-left);
    const height=Math.max(1,clamp(Math.ceil(maxY(points))+3,top+1,h)-top);
    const quality=levels[detail],full=detail==='full',cap=Math.min(quality.cap,phone && detail==='medium'?480:Infinity,Math.max(w,h));
    // Spend the terrain raster on its projected volume alone.
    const rasterLeft=clamp(Math.floor(Math.min(...outline.map(p=>p.x)))-2,left,left+width-1);
    const rasterTop=clamp(Math.floor(minY(outline))-2,top,top+height-1);
    const rasterW=Math.max(1,Math.min(left+width,Math.ceil(Math.max(...outline.map(p=>p.x)))+2)-rasterLeft);
    const rasterH=Math.max(1,Math.min(top+height,Math.ceil(maxY(outline))+2)-rasterTop);
    const density=Math.min(quality.density,cap/Math.max(rasterW,rasterH));
    const layerW=Math.max(1,Math.round(rasterW*density)),layerH=Math.max(1,Math.round(rasterH*density));
    const state=[primary.x,primary.y,primary.z,primary.yaw,primary.pitch,primary.roll,actorColor,hidePortrait,plainTint,b.right.x,b.right.y,b.right.z,b.up.x,b.up.y,b.up.z,
      b.forward.x,b.forward.y,b.forward.z,b.fov,w,h,deviceDensity,eye.x,eye.y,eye.z,freeCamera,view,visionPlacement,worldScale,progress,wall,bodyRadius,range,ballZ,ratio,opacity,detail,zoom,landmark?.id,landmark?.name,snapshot.secondary?.x,snapshot.secondary?.y,snapshot.secondary?.z];
    const changed=!v.state || state.some((value,i)=>value!==v.state[i]);
    // Geometry and screens can move under a stationary camera; refresh those
    // samples on a bounded cadence. Focus, look and sizing stay immediate.
    if(!changed && time-v.last<quality.refresh)return;
    v.state=state;v.last=time;canvas.hidden=false;canvas.dataset.size=size;
    canvas.style.width=width+'px';canvas.style.height=height+'px';canvas.style.transform='translate('+left+'px,'+top+'px)';
    // The terrain has its own raster budget. Give the authored
    // portrait enough display pixels even on a dense phone screen.
    const dp=Math.min(deviceDensity,Math.max(1.5,28/Math.max(1,ballRadius)));
    const outW=Math.max(1,Math.round(width*dp)),outH=Math.max(1,Math.round(height*dp));
    if(canvas.width!==outW||canvas.height!==outH){canvas.width=outW;canvas.height=outH;}
    if(v.layer.width!==layerW||v.layer.height!==layerH){v.layer.width=layerW;v.layer.height=layerH;}
    const paint=v.layer.getContext('2d'),dx=layerW/rasterW,dy=layerH/rasterH;
    paint.setTransform(dx,0,0,dy,-rasterLeft*dx,-rasterTop*dy);paint.clearRect(rasterLeft,rasterTop,rasterW,rasterH);
    const angle=Math.abs(b.forward.y),alpha=opacity*(.82+.18*angle);
    // The projector rotates with the avatar. Express world samples in the
    // full inverse mount basis before the optical camera views the hologram.
    const {right:ax,up:ay,forward:az}=mount,axes=mount;
    function local(point) {
      const x=(point.x-primary.x)/range,y=(point.y-primary.y)/range,z=(point.z-primary.z)/range;
      return {x:x*ax.x+y*ax.y+z*ax.z,y:x*ay.x+y*ay.y+z*ay.z,
        z:x*az.x+y*az.y+z*az.z+ballZ,u:point.u??0,v:point.v??0};
    }
    const surveyBack=Number.isFinite(pan)?back+(panBack-back)*clamp(pan,0,1):back;
    const planes=[['x',-breadth,1],['x',breadth,-1],['y',lo,1],['y',hi,-1],['z',surveyBack,1],['z',front,-1]];
    const scene=[];let rearFaces=0,frontFaces=0,solidOpacityLimit=.82;
    // The upper rim sits in the glass plane. Only the portion of an opaque
    // face on the eye's side of that plane can interrupt the trim.
    const rimCover=[],eyeSide=deckHeight>=0?1:-1;
    const rimEdges=glass.map((a,i)=>{
      const b=glass[(i+1)%glass.length];
      return {left:Math.min(a.x,b.x)-2,right:Math.max(a.x,b.x)+2,
        top:Math.min(a.y,b.y)-2,bottom:Math.max(a.y,b.y)+2};
    });
    function coverRim(vertices,points){
      let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity;
      for(const {x,y} of points){
        x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);
      }
      if(!rimEdges.some(e=>x1>=e.left && x0<=e.right && y1>=e.top && y0<=e.bottom))return;
      const inFront=p=>(p.y-railY)*eyeSide>0;
      if(!vertices.some(inFront))return;
      const face=vertices.every(inFront)?points:project(cut(vertices,'y',railY,eyeSide));
      if(face.length>=3)rimCover.push(face);
    }
    function clipCode(p){
      return (p.x < -breadth?1:0)|(p.x>breadth?2:0)|(p.y<lo?4:0)|(p.y>hi?8:0)|
        (p.z<surveyBack?16:0)|(p.z>front?32:0);
    }
    function primitive(vertices,color,edge,texture,lines=false,material,mirrored=false){
      let crossed=0,common=63;
      for(const p of vertices){
        const code=p.clipCode??=clipCode(p);
        crossed|=code;common&=code;
      }
      if(common)return;
      let cropped=vertices;
      for(let i=0;crossed && i<planes.length;i++){
        if(!(crossed & (1<<i)))continue;
        const [axis,val,side]=planes[i];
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
      const points=project(cropped);
      if(points.length<(lines?2:3))return;
      if(material && !lines && material.side!==2){
        const [a,b,c]=points,area=(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
        if((material.side===0)!==mirrored ? area>=0 : area<=0)return;
      }
      if(cropped.some(q=>q.z<ballZ-.001))rearFaces++;
      if(cropped.some(q=>q.z>ballZ+.001))frontFaces++;
      // Equal-depth faces can sum to different floating-point values as the
      // camera moves. Keep their authored order at subpixel depth differences.
      const depth=points.reduce((sum,p)=>sum+p.depth,0)/points.length;
      // A closer solid must leave some of a landmark visible through it on
      // the survey itself. The outer canvas opacity only reveals the main view.
      const opacity=Math.min(material?.opacity??1,material && !texture && !lines ? solidOpacityLimit : 1);
      if(!lines && material && !material.transparent && (material.opacity??1)===1)coverRim(cropped,points);
      scene.push({points,color,edge,texture,lines,opacity,depthKey:Math.round(depth*1e6)});
    }
    const primitiveBudget=detail==='medium'?(phone?1600:2600):quality.primitives;
    const terrainBudget=Math.floor(primitiveBudget*.4);
    const opticalGain=gain*unitsPerMetre/range;
    const paintArea=progress===0 && deckHeight>=0 && relief.length?relief:outline;
    const x0=clamp(Math.min(...paintArea.map(p=>p.x))-1,0,w),x1=clamp(Math.max(...paintArea.map(p=>p.x))+1,0,w);
    const y0=clamp(minY(paintArea)-1,0,h),y1=clamp(maxY(paintArea)+1,0,h);
    const clipX0=(x0-w/2)/f,clipX1=(x1-w/2)/f,clipY0=(h/2-y1)/f,clipY1=(h/2-y0)/f;
    function inVolume(s){
      const c=local(s),ww=s.w/2,hh=s.h/2,dd=s.d/2;
      const extent=a=>Math.abs(a.x)*ww+Math.abs(a.y)*hh+Math.abs(a.z)*dd;
      const height=extent(axes.up)/range,depth=extent(axes.forward)/range;
      if(Math.abs(c.x)>breadth+extent(axes.right)/range || c.y+height<lo || c.y-height>hi ||
          c.z+depth<surveyBack || c.z-depth>front)return false;
      if(!s.model && !s.cabinetRoot && !s.round)return true;
      // The survey can extend outside its physical glass or beyond a screen edge.
      // With the complete inverse mount transform, world AABBs stay axis aligned
      // in the scaled hologram. Reject off-glass meshes before opening a model.
      const q=cameraPoint(c),ex=opticalGain*extent(b.right),ey=opticalGain*extent(b.up),ez=opticalGain*extent(b.forward);
      const nearZ=Math.max(near,q.z-ez),farZ=q.z+ez;
      return farZ>=near && q.x+ex>=clipX0*(clipX0<0?farZ:nearZ) && q.x-ex<=clipX1*(clipX1>0?farZ:nearZ) &&
        q.y+ey>=clipY0*(clipY0<0?farZ:nearZ) && q.y-ey<=clipY1*(clipY1>0?farZ:nearZ);
    }
    const mesh=plateauShapes(terrain,unitsPerMetre,projector,terrainPreview);
    const {plates,plateTests,branchTests}=surveyTerrain(mesh,inVolume);
    const distanceSq=s=>(s.x-primary.x)**2+(s.y-primary.y)**2+(s.z-primary.z)**2;
    const nearest=items=>items.sort((a,b)=>distanceSq(a)-distanceSq(b)).slice(0,quality.solids);
    // Nearby cabinet pieces must not spend the entire terrain budget.
    // The unfolded map shows routes across its full footprint at low detail.
    // The clip box lives in map coordinates. Enclose its eight rotated corners
    // in world units before the renderer materializes any survey records.
    const bounds={min:{},max:{}};
    for(const axis of ['x','y','z']){
      const center=primary[axis]+range*(ay[axis]*(lo+hi)/2+az[axis]*((surveyBack+front)/2-ballZ));
      const extent=range*(Math.abs(ax[axis])*breadth+Math.abs(ay[axis])*(hi-lo)/2+Math.abs(az[axis])*(front-surveyBack)/2);
      const pad=32*Number.EPSILON*(1+Math.abs(center)+extent);
      bounds.min[axis]=(center-extent-pad)*unitsPerMetre;
      bounds.max[axis]=(center+extent+pad)*unitsPerMetre;
    }
    const solids=readSolids ? readSolids(bounds) : snapshot.solids??[];
    const props=[],surfaces=new Map();
    const overviewTerrain=range>80;
    for(const s of solids){
      if(!finite(s) || !inVolume(s))continue;
      if(s.terrainSurface && mesh.byId.has(s.plateId)){
        if(!overviewTerrain){
          if(!surfaces.has(s.plateId))surfaces.set(s.plateId,[]);
          surfaces.get(s.plateId).push(s);
        }
      }else props.push(s);
    }
    let triangles=0,models=0;
    // The board ribbon is thinner than a map texel in overview. Its real
    // end-to-end path stays continuous even outside the solid-face budget.
    if(overviewTerrain)for(const s of plates){
      if(!s.spiral)continue;
      const top=s.corners.slice(4);
      const midpoint=(a,b)=>local({x:(a.x+b.x)/2,y:(a.y+b.y)/2,z:(a.z+b.z)/2});
      primitive([midpoint(top[0],top[3]),midpoint(top[1],top[2])],s.edge,null,null,true);
    }
    // At ordinary zoom use the actual paving, including clipped slab edges,
    // checker materials and facade cutouts. Admit an entire plate together.
    // Wide surveys keep their complete low-cost terrain footprint.
    const samples=[];
    let terrainCost=0;
    for(const plate of nearest(overviewTerrain?plates.filter(s=>!s.spiral):plates)){
      const resident=surfaces.get(plate.plateId);
      if(resident && snapshot.cabinetHologram && terrainCost<terrainBudget){
        const parts=resident.map(s=>({s,model:snapshot.cabinetHologram(s.model,unitsPerMetre,quality.perMesh)}));
        const cost=parts.reduce((sum,p)=>sum+p.model.cost,0);
        if(cost && terrainCost+cost<=terrainBudget){
          terrainCost+=cost;
          samples.push(...parts);
          continue;
        }
      }
      samples.push({s:plate});
    }
    const visibleProps=nearest(props);
    // With a single cabinet in the survey, its own enclosure cannot obscure
    // another prop. Structural faces in front of that cabinet still fade.
    const singleCabinet=visibleProps.length===1 && visibleProps[0].cabinet ? visibleProps[0] : null;
    for(const s of visibleProps)samples.push({s});
    for(const {s,model:terrainModel} of samples){
      solidOpacityLimit=s===singleCabinet ? 1 : .82;
      const root=s.model??s.cabinetRoot;
      if(root?.isSprite || s.round){
        const sprite=root?.isSprite?root:null,portrait=s.portrait;
        const material=sprite?.material??(portrait?{side:2,opacity:s.ghost ? .45 : 1}:null);
        const image=sprite?material.map?.image:portrait?.detail;
        if((sprite || portrait) && (material.visible===false || !image || !snapshot.textureTriangle))continue;
        // A billboard's broad-phase bounding sphere includes every rotation.
        // Paint the actual flat image or round marker in the optical plane.
        const m=sprite?.matrixWorld.elements;
        const center=sprite?{x:m[12]/unitsPerMetre,y:m[13]/unitsPerMetre,z:m[14]/unitsPerMetre}:s;
        const spanX=sprite?Math.hypot(m[0],m[1],m[2])/unitsPerMetre:s.w*(portrait?.frameRatio??1);
        const spanY=sprite?Math.hypot(m[4],m[5],m[6])/unitsPerMetre:s.h*(portrait?.frameRatio??1);
        const rotation=material?.rotation??0,cos=Math.cos(rotation),sin=Math.sin(rotation);
        function point(u,v){
          const x=(u-(sprite?.center.x??.5))*spanX,y=(v-(sprite?.center.y??.5))*spanY;
          const rx=x*cos-y*sin,ry=x*sin+y*cos;
          return local({x:center.x+b.right.x*rx+b.up.x*ry,y:center.y+b.right.y*rx+b.up.y*ry,
            z:center.z+b.right.z*rx+b.up.z*ry,u,v});
        }
        if(image){
          const tile={image,paint:snapshot.textureTriangle};
          primitive([point(0,0),point(1,0),point(1,1),point(0,1)],null,null,tile,false,material);
        }else{
          const disc=Array.from({length:12},(_,i)=>point(.5+.5*Math.cos(i*Math.PI/6),.5+.5*Math.sin(i*Math.PI/6)));
          primitive(disc,s.color??projector.ink.body);
        }
        continue;
      }
      if(root){
        if(triangles>=primitiveBudget || !snapshot.cabinetHologram)continue;
        const depth=cameraPoint(local(s)).z;
        const span=f*density*gain*unitsPerMetre*Math.max(s.w,s.h,s.d)/(range*Math.max(near,depth));
        if(span<.65)continue;
        const partLimit=s.cabinet && detail!=='low' && span>=(phone?48:32)?Math.max(512,quality.perMesh):
          Math.min(quality.perMesh,span<12?48:phone && span<48?96:Infinity);
        const model=terrainModel??snapshot.cabinetHologram(root,unitsPerMetre,partLimit);
        models++;
        for(const part of model.parts){
          const {step,indices,material}=part;
          let cost=indices.length/step;
          if(triangles+cost>primitiveBudget){
            // Packed meshes may contain several independent authored parts.
            // Spend the last triangles in the same units as their source.
            const group=part.geometry?.userData?.surveyPrimitiveGroup;
            if(!group)continue;
            cost=Math.floor((primitiveBudget-triangles)/group)*group;
          }
          if(!cost)continue;
          triangles+=cost;
          const verts=part.vertices.map(local);
          const texture=part.mesh.userData.hologramSource?.()??(material.map??material.uniforms?.surfaceMap?.value)?.image;
          const tile=texture && step===3?{image:texture,paint:model.textureTriangle}:null;
          for(let i=0;i<cost*step;i+=step){
            const points=[verts[indices[i]],verts[indices[i+1]]];
            if(step===3)points.push(verts[indices[i+2]]);
            primitive(points,part.paint[i/step]??part.base,null,tile,step===2,material,part.mirrored);
          }
        }
        continue;
      }
      const pts=(s.corners??corners(s.x-s.w/2,s.x+s.w/2,s.y-s.h/2,s.y+s.h/2,s.z-s.d/2,s.z+s.d/2)).map(local);
      const edge=s.cabinetRoot?.userData.enamelAccent;
      const outline=Number.isInteger(edge)?'#'+edge.toString(16).padStart(6,'0'):null;
      for(const face of faces)primitive(face.map(i=>pts[i]),s.tint??(s.cabinet?projector.ink.cabinet:projector.ink.block),s.edge??(s.selected?projector.ink.selected:outline??projector.ink.edge));
    }
    scene.sort((a,b)=>b.depthKey-a.depthKey);
    paint.lineJoin='round';
    let lastPaint,lastAlpha;
    for(const item of scene){
      const {points,color,edge,texture,lines}=item;
      if(lastAlpha!==item.opacity)paint.globalAlpha=lastAlpha=item.opacity;
      if(lines){line(paint,points,color,Math.max(.85,1/dx));continue;}
      paint.beginPath();paint.moveTo(points[0].x,points[0].y);
      for(let i=1;i<points.length;i++)paint.lineTo(points[i].x,points[i].y);
      paint.closePath();
      const tw=texture && (texture.image.videoWidth || texture.image.width),th=texture && (texture.image.videoHeight || texture.image.height);
      if(tw && th){
        const tex=points.map(p=>({...p,u:p.u*tw,v:(1-p.v)*th}));
        for(let j=1;j<tex.length-1;j++)texture.paint(paint,texture.image,tex[0],tex[j],tex[j+1]);
        lastPaint=lastAlpha=undefined;
      }else {
        if(lastPaint!==color)paint.fillStyle=lastPaint=color;
        paint.fill();
      }
      if(edge){paint.strokeStyle=edge;paint.lineWidth=full?1:Math.max(1,1/dx*.56);paint.stroke();}
    }
    function locationOnMap(point){
      if(!finite(point))return null;
      const p=local(point);
      if(!planes.every(([axis,edge,side])=>(p[axis]-edge)*side>=0))return null;
      const q=cameraPoint(p);
      if(q.z<near)return null;
      const at=screen(q);
      return at.x>=0 && at.x<=w && at.y>=0 && at.y<=h?at:null;
    }
    const secondary=locationOnMap(snapshot.secondary);
    if(secondary){
      paint.fillStyle=projector.ink.observer;
      paint.fillRect(secondary.x-2/dx,secondary.y-2/dy,4/dx,4/dy);
    }
    paint.globalAlpha=1;
    const sx=outW/width,sy=outH/height;
    ctx.setTransform(sx,0,0,sy,-left*sx,-top*sy);ctx.clearRect(left,top,width,height);
    ctx.globalAlpha=1;
    function drawBodyOutline(){
      ctx.globalAlpha=bodyOutline;ctx.strokeStyle=projector.ink.body;ctx.lineWidth=1.25;
      ctx.beginPath();
      for(let i=0;i<8;i++){
        const a=i*Math.PI/4,half=.11;
        ctx.moveTo(anchor.x+bodyRadius*Math.cos(a-half),anchor.y+bodyRadius*Math.sin(a-half));
        ctx.lineTo(anchor.x+bodyRadius*Math.cos(a+half),anchor.y+bodyRadius*Math.sin(a+half));
      }
      ctx.stroke();
    }
    // The glass and bevel project from the physical datum. A narrow line
    // in display pixels preserves the newer frame at long viewing distances.
    function fill(points,color,alpha){
      if(points.length<3)return;
      ctx.globalAlpha=alpha;ctx.fillStyle=color;ctx.beginPath();
      ctx.moveTo(points[0].x,points[0].y);
      for(const p of points.slice(1))ctx.lineTo(p.x,p.y);
      ctx.closePath();ctx.fill();ctx.globalAlpha=1;
    }
    function drawGlass(){
      if(deckHeight>=0)fill(glass,'#070b10',1);
      else fill(glass,projector.casing.base,.16);
    }
    const maskTrim=rimCover.length>0 && opacity>0;
    if(!maskTrim){
      if(showBody)drawBodyOutline();
      drawGlass();
      for(const side of sides)fill(side,projector.casing.wall,.64);
    }
    if(glass.length)line(ctx,[...glass,glass[0]],projector.casing.lip,1.35);
    // Short returns along both sides of each corner retain the arcade
    // housing's metal trim without enlarging the outer footprint.
    for(let i=0;i<upper.length;i++){
      const a=upper[i],previous=upper[(i+3)%4],next=upper[(i+1)%4];
      const inset=toward=>({x:a.x+.055*(toward.x-a.x),y:a.y,z:a.z+.055*(toward.z-a.z)});
      const cap=[inset(previous),a,inset(next)].map(cameraPoint);
      if(cap.every(p=>p.z>=near))line(ctx,cap.map(screen),projector.ink.body,1.65);
    }
    const nearBevel=sides.at(-1);
    if(nearBevel?.length===4 && nearBevel.every(p=>p.depth>near)){
      line(ctx,nearBevel.slice(0,2),projector.casing.lip,1);
    }
    // Remove covered trim alone. A low resting opacity still dims the
    // hologram, without printing a bright metal stripe through a cabinet.
    if(maskTrim){
      ctx.save();ctx.globalCompositeOperation='destination-out';ctx.globalAlpha=1;
      ctx.fillStyle='#000';ctx.beginPath();
      for(let face of rimCover){
        // Consistent winding unions overlapping faces in a single fill.
        let winding=0;
        for(let i=0,j=face.length-1;i<face.length;j=i++)winding+=face[j].x*face[i].y-face[i].x*face[j].y;
        if(winding<0)face=face.slice().reverse();
        ctx.moveTo(face[0].x,face[0].y);
        for(let i=1;i<face.length;i++)ctx.lineTo(face[i].x,face[i].y);
        ctx.closePath();
      }
      ctx.fill();
      // Add the backing behind the surviving ink. Both passes use the
      // same glass, bevel and optical projections as the input footprint.
      ctx.globalCompositeOperation='destination-over';
      for(let i=sides.length-1;i>=0;i--)fill(sides[i],projector.casing.wall,.64);
      drawGlass();
      if(showBody)drawBodyOutline();
      ctx.restore();
    }
    // Fade in geometry beyond the glass as the survey opens. The normal
    // map stays at its chosen opacity on both sides of the fold.
    const opened=clamp(Math.max(progress,Math.abs(housingRange-nearRange)/nearRange,-deckHeight/16),0,1);
    const outside=opened*opened*(3-2*opened);
    function drawTerrain(outsideGlass){
      ctx.save();
      if(outside<1){
        ctx.beginPath();
        if(outsideGlass)ctx.rect(rasterLeft,rasterTop,rasterW,rasterH);
        for(const [i,p] of relief.entries())i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y);
        ctx.closePath();ctx.clip('evenodd');
      }
      ctx.imageSmoothingEnabled=true;ctx.globalAlpha=alpha*(outsideGlass?outside:1);
      ctx.drawImage(v.layer,rasterLeft,rasterTop,rasterW,rasterH);ctx.restore();
    }
    drawTerrain(false);
    if(outside>0 && outside<1)drawTerrain(true);
    // A place symbol survives after its physical footprint becomes too
    // small to identify. Its leader follows the true survey coordinates.
    // More distant ground and observers keep their full zoom range.
    let placeSymbol=null;
    if(landmark && visionPlacement==='auto' && coverage>=4){
      const slab=mesh.byId.get(landmark.id);
      const at=locationOnMap(slab);
      if(at){
        const footprint=project(slab.corners.slice(4).map(local));
        const span=Math.max(...footprint.map(p=>Math.hypot(p.x-at.x,p.y-at.y)))*2;
        if(footprint.length===4 && span<12){
          ctx.font='600 13px system-ui,sans-serif';ctx.textBaseline='middle';
          const textWidth=locusText.width(ctx,landmark.name);
          const gap=Math.max(12,ballRadius+6);
          if(width>=textWidth+8 && height>=20){
            const x=clamp(at.x-textWidth-gap,left+4,left+width-textWidth-4);
            const y=clamp(at.y-gap,top+10,top+height-10);
            const end={x:clamp(at.x,x,x+textWidth),y};
            line(ctx,[at,end],projector.casing.lip,1.5);
            ctx.strokeStyle=projector.ink.body;ctx.lineWidth=1.5;ctx.strokeRect(at.x-2,at.y-2,4,4);
            ctx.strokeStyle=projector.casing.base;ctx.lineWidth=3;
            locusText.stroke(ctx,landmark.name,x,y);ctx.fillStyle=projector.ink.body;
            locusText.fill(ctx,landmark.name,x,y);
            placeSymbol={name:landmark.name,anchor:at,x,y,width:textWidth};
          }
        }
      }
    }
    if(paintPortrait){
      ctx.globalAlpha=1;
      globalThis.drawGravyAvatar?.(ctx,hand.x,hand.y,ballRadius,b,primary,actorColor,false,plainTint);
    }
    // A remote observation may project inside the persistent portrait or
    // its place label at this scale. Keep its dot at the actual location.
    if(placeSymbol && secondary){
      ctx.fillStyle=projector.ink.observer;
      ctx.fillRect(secondary.x-2,secondary.y-2,4,4);
    }
    // Clip the interaction polygon at the actual screen edges, including
    // when an observer flies through or alongside the projector.
    let frame=frameSilhouette([...glass,...sides.flat()].map(p=>({...p,z:0})));
    for(const [axis,value,side] of [['x',0,1],['x',w,-1],['y',0,1],['y',h,-1]])frame=cut(frame,axis,value,side);
    const socketPoint=cameraPoint(projector.socket.position);
    const socket=socketPoint.z>=near?screen(socketPoint):null;
    const position=clampPoint(hand??frame[0]??outline[0]);
    v.placement={x:position.x,y:position.y,radius:Math.max(ballRadius+4,Math.min(rasterW,rasterH)/2),ballRadius,progress,range,width,height,placeSymbol,
      pan:visiblePan,panStops:visibleStops?panStops.map(screen):null,emerging:follow && nearMap<1,
      worldScale,inverted:b.up.y<0,planeY:base.y,detail,opacity,physicalScale:gain,coverage,visionPlacement,visionOpacity:visionOpacity(view,overviewProgress,visionPlacement),pupil,rearFaces,frontFaces,opticalPitch:Math.asin(clamp(b.forward.y,-1,1)),
      lockPoint:socket&&{...socket,radius:4},angleOpacity:alpha,modelCount:models,modelPrimitives:triangles,
      rasterWidth:layerW,rasterHeight:layerH,plateTests,branchTests,frame:frame.map(q=>[q.x,q.y]),
      hitRegion:frame.length>=3?'polygon('+frame.map(p=>p.x.toFixed(2)+'px '+p.y.toFixed(2)+'px').join(',')+')':'inset(50%)'};
  }
  function placement(canvas){return !canvas?.hidden && views.get(canvas)?.placement || null;}
  function visionOpacity(view,progress,mode='auto'){
    if(mode!=='auto' || !['follow','close','wide'].includes(view))return 1;
    return clamp((4-Math.max(1,progress||1))/2,0,1);
  }
  function draw(canvas,snapshot,options={}){
    drawHousing(canvas,snapshot,options);
    // Culling the physical map can remove its hit target at any angle. The
    // lens still determines whether the forward world contributes this frame.
    return placement(canvas)??{visionOpacity:visionOpacity(options.view,options.overviewProgress,options.visionPlacement)};
  }
  return Object.freeze({draw,hide,placement,visionOpacity,overviewRatio,setSize,setOpacity,setDetail,get size(){return size;},get opacity(){return opacity;},get detail(){return detail;}});
})();
