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
    low:{cap:216,density:1,perMesh:96,primitives:1800,refresh:100},
    medium:{cap:960,density:1,perMesh:192,primitives:4800,refresh:80},
    full:{cap:1500,density:1.35,perMesh:18000,primitives:18000,refresh:65}
  };
  let size=saved('size'),detail=saved('detail'),opacity=.58;
  if(!Object.hasOwn(levels,detail))detail='medium';
  if(!Object.hasOwn(sizes,size))size='medium';
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  const overviewRatio=scale=>clamp(sizes[size]*scale,.16,3.4);
  const finite=p=>p && [p.x,p.y,p.z].every(Number.isFinite);
  const dot=(a,b)=>a.x*b.x+a.y*b.y+a.z*b.z;
  function inspectionPose(b,primary,unit,inspection){
    if(!inspection || (!inspection.yaw && !inspection.pitch))return b;
    const yaw=inspection.yaw,pitch=inspection.pitch;
    const cosine=Math.cos(yaw),sine=Math.sin(yaw);
    const aroundY=v=>({x:v.x*cosine+v.z*sine,y:v.y,z:v.z*cosine-v.x*sine});
    const right=aroundY(b.right),c=Math.cos(pitch),s=Math.sin(pitch);
    function rotate(v){
      const p=aroundY(v),parallel=dot(right,p)*(1-c);
      return {x:p.x*c+(right.y*p.z-right.z*p.y)*s+right.x*parallel,
        y:p.y*c+(right.z*p.x-right.x*p.z)*s+right.y*parallel,
        z:p.z*c+(right.x*p.y-right.y*p.x)*s+right.z*parallel};
    }
    const offset=rotate({x:b.eye.x-primary.x*unit,y:b.eye.y-primary.y*unit,z:b.eye.z-primary.z*unit});
    return {...b,right,up:rotate(b.up),forward:rotate(b.forward),
      eye:{x:primary.x*unit+offset.x,y:primary.y*unit+offset.y,z:primary.z*unit+offset.z}};
  }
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
  function preparePlate(shape,unit,projector){
    if(shape.corners)return;
    const p=shape.plate;
    const track=p.nookTrack;
    const top=p.corners?.length===4?p.corners.map(([x,z],i)=>({
      x:x/unit,z:z/unit,y:-(track?(i===0 || i===3?track.from[1]:track.to[1]):
        p.floor+(p.gradeX||0)*(x-p.minX)/(p.maxX-p.minX||1)+(p.gradeZ||0)*(z-p.minZ)/(p.maxZ-p.minZ||1))/unit
    })):[[0,0],[1,0],[1,1],[0,1]].map(([ix,iz])=>({
      x:(ix?p.maxX:p.minX)/unit,z:(iz?p.maxZ:p.minZ)/unit,
      y:-(p.floor+ix*(p.gradeX||0)+iz*(p.gradeZ||0))/unit
    }));
    shape.corners=[...top.map(v=>({...v,y:v.y-p.thickness/unit})),...top];
    const color=Number.isInteger(p.color)?projector.terrainPaint(p):projector.ink.ground;
    const channels=[color>>16 & 255,color>>8 & 255,color & 255];
    const tint=(brightness,alpha)=>'rgba('+channels.map(v=>Math.min(255,Math.round(v*brightness+26))).join(',')+','+alpha+')';
    shape.tint=tint(1.42,.59);
    shape.edge=Number.isInteger(track?.ink)?'#'+track.ink.toString(16).padStart(6,'0'):tint(2.05,.89);
  }
  function plateauShapes(terrain,unit,projector,preview) {
    if(!Array.isArray(terrain)){
      if(!preview?.length)return emptySurvey;
      terrain=emptySurvey.shapes;
    }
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
      const gx=p.gradeX||0,gz=p.gradeZ||0;
      let lo=-(p.floor+Math.max(0,gx)+Math.max(0,gz))/unit-p.thickness/unit;
      let hi=-(p.floor+Math.min(0,gx)+Math.min(0,gz))/unit;
      const shape={plate:p,moving:Boolean(p.drifting),ribbon:p.region==='spiral-boards' || Boolean(p.nookTrack),plateId:p.id,
        x:(p.minX+p.maxX)/(2*unit),z:(p.minZ+p.maxZ)/(2*unit),
        w:(p.maxX-p.minX)/unit,d:(p.maxZ-p.minZ)/unit,ground:true};
      // Bounds suffice to index thousands of catalog plates on the first frame.
      // Rotated slopes need their true footprint, and drifting plates carry their corners.
      if((p.corners?.length===4 && (gx || gz || p.nookTrack)) || p.drifting){
        preparePlate(shape,unit,projector);
        lo=Math.min(...shape.corners.map(v=>v.y));hi=Math.max(...shape.corners.map(v=>v.y));
      }
      shape.y=(lo+hi)/2;shape.h=hi-lo;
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
  // The avatar can move from the upper to the lower lip. Intersect the
  // convex footprint at its horizontal midpoint, including a banked housing.
  function panRail(aperture){
    if(aperture.length<3)return null;
    const xs=aperture.map(p=>p.x),x=(Math.min(...xs)+Math.max(...xs))/2,ys=[];
    for(let i=0,j=aperture.length-1;i<aperture.length;j=i++){
      const a=aperture[j],b=aperture[i];
      if((a.x<=x && x<b.x)||(b.x<=x && x<a.x))ys.push(a.y+(b.y-a.y)*(x-a.x)/(b.x-a.x));
    }
    return ys.length>=2?[{x,y:Math.min(...ys)},{x,y:Math.max(...ys)}]:null;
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
  // Warp in display space, after near-plane clipping. Long projected edges
  // need intermediate samples; shared edges use the same interpolation in
  // either winding. Small faces keep their original vertex count.
  function screenLens(project,left,top,width,height,coverage){
    if(!project || !coverage || width<=0 || height<=0)return null;
    function point(p){
      const q=project(p.x-left,p.y-top,width,height,coverage);
      return {...p,x:q.x+left,y:q.y+top};
    }
    const clear=1-coverage;
    function central(p){
      const x=2*(p.x-left)/width-1,y=2*(p.y-top)/height-1;
      return x*x+y*y<=clear*clear;
    }
    function span(a,b){
      return Math.max(Math.abs(a.x-b.x)/width,Math.abs(a.y-b.y)/height);
    }
    function path(points,closed=true){
      if(points.length<=1 || points.every(central))return points;
      const out=[];
      for(let i=0;i<points.length;i++){
        const a=points[i],b=points[(i+1)%points.length];
        const from=point(a);out.push(from);
        if(!closed && i===points.length-1)break;
        const steps=Math.min(24,Math.ceil(12*span(a,b)));
        if(steps<=1)continue;
        const to=point(b),ex=to.x-from.x,ey=to.y-from.y;
        const tolerance=.25*Math.hypot(ex,ey);
        for(let j=1;j<steps;j++){
          const t=j/steps;
          const p=point({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,depth:a.depth+(b.depth-a.depth)*t,
            u:a.u+(b.u-a.u)*t,v:a.v+(b.v-a.v)*t});
          if(Math.abs(ex*(p.y-from.y)-ey*(p.x-from.x))>tolerance)out.push(p);
        }
      }
      return out;
    }
    // Sample the interior of a large portrait or cabinet screen as well as
    // its outline. All patches keep the UVs of the original optical image.
    function texture(paint,image,a,b,c){
      if(central(a) && central(b) && central(c)){paint(image,a,b,c);return;}
      const divisions=Math.min(8,Math.max(1,Math.ceil(8*Math.max(span(a,b),span(b,c),span(c,a)))));
      let previous;
      for(let row=0;row<=divisions;row++){
        const next=[];
        for(let col=0;col<=divisions-row;col++){
          const i=col/divisions,j=row/divisions,k=1-i-j;
          next.push(point({x:k*a.x+i*b.x+j*c.x,y:k*a.y+i*b.y+j*c.y,
            u:k*a.u+i*b.u+j*c.u,v:k*a.v+i*b.v+j*c.v}));
        }
        if(previous)for(let i=0;i<next.length;i++){
          paint(image,previous[i],previous[i+1],next[i]);
          if(i+1<next.length)paint(image,previous[i+1],next[i+1],next[i]);
        }
        previous=next;
      }
    }
    return {point,path,texture};
  }
  // The lens table is normalized to the optical image. Camera movement can
  // change its screen bounds without rebuilding the inverse projection.
  function warpedRaster(v,doc,paint,inverse,coverage,x0,y0,spanX,spanY){
    const size=48,stride=size+1;
    let lut=v.lensTable;
    if(!lut || v.lensCoverage!==coverage){
      lut=v.lensTable=new Float32Array(stride*stride*2);v.lensCoverage=coverage;
      for(let y=0;y<=size;y++)for(let x=0;x<=size;x++){
        const i=2*(y*stride+x),p=inverse(x/size,y/size,1,1,coverage);
        lut[i]=p.x-x/size;lut[i+1]=p.y-y/size;
      }
    }
    const w=v.layer.width,h=v.layer.height;
    const result=v.curvedLayer??=doc.createElement('canvas');
    if(result.width!==w)result.width=w;
    if(result.height!==h)result.height=h;
    const ctx=result.getContext('2d');
    const src=paint.getImageData(0,0,w,h).data;
    let image=v.curvedPixels;
    if(!image || image.width!==w || image.height!==h)image=v.curvedPixels=ctx.createImageData(w,h);
    const dst=image.data;dst.set(src);
    const clear=(1-coverage)**2;
    for(let y=Math.max(0,Math.ceil(y0-.5));y<Math.min(h,y0+spanY-.5);y++){
      const ny=(y+.5-y0)/spanY,yy=(2*ny-1)**2,gy=ny*size,iy=Math.floor(gy),ty=gy-iy;
      for(let x=Math.max(0,Math.ceil(x0-.5));x<Math.min(w,x0+spanX-.5);x++){
        const nx=(x+.5-x0)/spanX,xx=(2*nx-1)**2;
        if(xx+yy-xx*yy<=clear)continue;
        const gx=nx*size,ix=Math.floor(gx),tx=gx-ix,i=2*(iy*stride+ix),j=i+2*stride;
        const u=clamp(x+spanX*((1-ty)*((1-tx)*lut[i]+tx*lut[i+2])+ty*((1-tx)*lut[j]+tx*lut[j+2])),0,w-1);
        const s=clamp(y+spanY*((1-ty)*((1-tx)*lut[i+1]+tx*lut[i+3])+ty*((1-tx)*lut[j+1]+tx*lut[j+3])),0,h-1);
        const left=Math.floor(u),top=Math.floor(s),fx=u-left,fy=s-top,d=4*(y*w+x);
        const a=4*(top*w+left),b=left+1<w?a+4:a,c=top+1<h?a+4*w:a,e=c+(b-a);
        const wa=(1-fy)*(1-fx)*src[a+3],wb=(1-fy)*fx*src[b+3],wc=fy*(1-fx)*src[c+3],we=fy*fx*src[e+3];
        const alpha=wa+wb+wc+we;dst[d+3]=alpha;
        for(let k=0;k<3;k++)dst[d+k]=alpha?(wa*src[a+k]+wb*src[b+k]+wc*src[c+k]+we*src[e+k])/alpha:0;
      }
    }
    ctx.putImageData(image,0,0);
    return result;
  }
  function drawHousing(canvas,snapshot,{anchor,physicalFootprint,viewport,actorColor,hidePortrait=false,plainTint=false,zoom=1,scale=1,magnification=1,pan=null,terrain,landmark,view,freeCamera=false,overviewProgress,visionPlacement='auto',inspection,fisheye=.22,worldFisheye=0,projectLens,unprojectLens,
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
    // During close pullback match the travel of the follow rail, holding the
    // survey's apparent zoom. At ordinary follow a map metre is a world metre.
    const worldScale=follow?(zoom>1?(5/zoom-1)/4:1):freeCamera?1:Math.min(1,.25/zoom);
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
      const startDepth=calibrated?b.levelFollowDepth/unitsPerMetre:
        (dx*b.forward.x+dy*b.forward.y+dz*b.forward.z)/(zoom>1?worldScale:1/zoom);
      const span=w*(w<h?.53:.46)*ratio,along=calibrated?1:dot(forward,b.forward);
      const divisor=2*f*nearBreadth+span*Math.max(0,along);
      if(startDepth>0)nearRange=span*startDepth/divisor;
    }
    const housingRange=nearRange+(.27*wall*ratio-nearRange)*t;
    const mapZoom=Number.isFinite(magnification) && magnification>0?magnification:1;
    const range=1/mapZoom;
    const authoredBreadth=(1-t)*nearBreadth+t*(.48/.27);
    let breadth=authoredBreadth,back=-1,panBack=-1;
    const gain=housingRange*worldScale*opticalScale*nearMap;
    let front=t;
    // The complete map sits below and behind the avatar's actual view.
    // Its portrait, terrain, socket and rails share one physical transform.
    const centered=freeCamera?0:visionPlacement==='aligned'?t:visionPlacement==='auto'?clamp((coverage-1)/3,0,1):0;
    const offset=-t*(1+.02*wall/housingRange)*(1-centered);
    const drop=-t*.06*wall*opticalScale*(1-centered);
    let lo=-.39,hi=.49;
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
    const optics=b.projection??{x:2*f/w,y:2*f/h,offsetX:0,offsetY:0};
    const screen=q=>({x:w/2*(1-optics.offsetX+optics.x*q.x/q.z),y:h/2*(1+optics.offsetY-optics.y*q.y/q.z),depth:q.z,u:q.u,v:q.v});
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
    const visiblePan=Number.isFinite(pan)?clamp(pan,0,1):.5;
    // A shallow bevel gives the frame depth when the datum is edge-on.
    const rimHeight=.026*(1+front),lower=ring(railY-rimHeight),upper=ring(railY);
    const datum=projector.localPoint(upper[0]),normalPoint=projector.localPoint({...upper[0],y:railY+1});
    const up={x:normalPoint.x-datum.x,y:normalPoint.y-datum.y,z:normalPoint.z-datum.z};
    const deckHeight=((eye.x-datum.x)*up.x+(eye.y-datum.y)*up.y+(eye.z-datum.z)*up.z)/Math.hypot(up.x,up.y,up.z);
    const hull=corners(-breadth,breadth,lo,hi,back,front);
    const projectedHull=faces.flatMap(face=>project(face.map(i=>hull[i])));
    const minY=points=>Math.min(...points.map(p=>p.y));
    const maxY=points=>Math.max(...points.map(p=>p.y));
    let outline=frameSilhouette(projectedHull);
    let glass=project(upper);
    let sides=lower.map((p,i)=>project([p,lower[(i+1)%4],upper[(i+1)%4],upper[i]]))
      .filter(edge=>edge.length>=3)
      .sort((a,b)=>b.reduce((n,p)=>n+p.depth,0)/b.length-a.reduce((n,p)=>n+p.depth,0)/a.length);
    // Close to the eye, the physical casing extends well below the
    // volume surveyed by the map. The display backing must include both.
    function cropToViewport(polygon){
      let result=polygon.map(p=>({...p,z:0}));
      for(const [axis,value,side] of [['x',0,1],['x',w,-1],['y',0,1],['y',h,-1]])result=cut(result,axis,value,side);
      return result;
    }
    // At first pullback the available glass is the visible part of the body.
    // Intersect a small centered window with the actual projected silhouette.
    let frame=cropToViewport(frameSilhouette([...glass,...sides.flat()]));
    const worldLens=screenLens(projectLens,0,0,w,h,worldFisheye);
    if(worldLens){
      frame=worldLens.path(frame);
      outline=worldLens.path(cropToViewport(outline));
      glass=worldLens.path(cropToViewport(glass));
      sides=sides.map(side=>worldLens.path(cropToViewport(side)));
    }
    let rail=panRail(frame);
    const neutralDiameter=Math.min(w,h)/48*32/unitsPerMetre;
    const openDeck=deck?.area>0 && rail && rail[1].y-rail[0].y>=neutralDiameter;
    const shell=follow && zoom>1 && !openDeck && (physicalFootprint?physicalFootprint.length>=3:anchor?.radius>0);
    if(follow && zoom>1 && !openDeck && physicalFootprint?.length===0){hide(canvas);return;}
    if(shell){
      const footprint=physicalFootprint?.length>=3?physicalFootprint.map(([x,y])=>({x,y,z:0})):
        Array.from({length:32},(_,i)=>({x:anchor.x+anchor.radius*Math.cos(i*Math.PI/16),
          y:anchor.y+anchor.radius*Math.sin(i*Math.PI/16),z:0}));
      const rim=cropToViewport(footprint);
      if(rim.length<3){hide(canvas);return;}
      // Near the crown, a pitch turn can move the center of the sphere
      // outside the lens or fill the entire screen with its clipped surface.
      // Keep the surveyed metre and pan position on the neutral rail. The
      // current physical silhouette still decides which pixels are visible.
      const neutral=b.neutralShell?b.neutralShell.map(([x,y])=>{
        const p={x:x*w,y:y*h,z:0};return worldLens?worldLens.point(p):p;
      }):rim;
      if(neutral.length<3){hide(canvas);return;}
      const xs=neutral.map(p=>p.x),ys=neutral.map(p=>p.y);
      const cx=(Math.min(...xs)+Math.max(...xs))/2,cy=(Math.min(...ys)+Math.max(...ys))/2;
      const opening=Math.max(2,Math.min(w,h)*.045*ratio);
      function clipWindow(polygon){
        for(const [axis,value,side] of [['x',cx-opening,1],['x',cx+opening,-1],['y',cy-opening,1],['y',cy+opening,-1]])
          polygon=cut(polygon,axis,value,side);
        return polygon;
      }
      frame=glass=outline=clipWindow(rim);sides=[];rail=panRail(clipWindow(neutral));
      if(frame.length<3 || !rail){hide(canvas);return;}
    }
    let aperture=frame;
    if(!rail){
      // Raised relief can still be visible when the glass is exactly edge-on.
      aperture=cropToViewport(outline);
      rail=panRail(aperture);
      if(!rail){hide(canvas);return;}
    }
    const points=[...aperture,...glass,...sides.flat()];
    if(Math.max(...points.map(p=>p.x))<0 || Math.min(...points.map(p=>p.x))>w || maxY(points)<0 || minY(points)>h){
      hide(canvas);return;
    }
    const deviceDensity=canvas.ownerDocument.defaultView.devicePixelRatio||1;
    const apertureLeft=Math.min(...aperture.map(p=>p.x)),apertureRight=Math.max(...aperture.map(p=>p.x));
    const apertureTop=minY(aperture),apertureBottom=maxY(aperture);
    const [topStop,bottomStop]=rail;
    const viewportScale=Math.min((apertureRight-apertureLeft)/w,(apertureBottom-apertureTop)/h);
    const imageScale=viewportScale*mapZoom;
    const imageX=(apertureLeft+apertureRight)/2;
    const imageLeft=imageX-w*viewportScale/2,imageRight=imageX+w*viewportScale/2;
    const imageTop=(apertureTop+apertureBottom-h*viewportScale)/2,imageBottom=imageTop+h*viewportScale;
    // Both zoom controls can reveal the entire district. Curvature vanishes
    // at the wide overview and stays off through the extreme pullback stops.
    const fade=clamp((Math.min(zoom,mapZoom)-.025)/.975,0,1);
    const lensCoverage=clamp(Number.isFinite(fisheye)?fisheye:.22,0,1)*fade*fade*(3-2*fade);
    const surveyLens=screenLens(projectLens,imageLeft,imageTop,imageRight-imageLeft,imageBottom-imageTop,lensCoverage);
    const imageY=(apertureTop+apertureBottom)/2+(bottomStop.y-topStop.y)*(visiblePan-.5);
    const focalX=w*.5*optics.x*imageScale,focalY=h*.5*optics.y*imageScale;
    const cx=imageX-w*.5*optics.offsetX*imageScale,cy=imageY+h*.5*optics.offsetY*imageScale;
    const surveyBasis=inspectionPose(b,primary,unitsPerMetre,inspection);
    const opticalEye={x:surveyBasis.eye.x/unitsPerMetre,y:surveyBasis.eye.y/unitsPerMetre,z:surveyBasis.eye.z/unitsPerMetre};
    function local(point){
      const delta={x:point.x-opticalEye.x,y:point.y-opticalEye.y,z:point.z-opticalEye.z};
      return {x:dot(delta,surveyBasis.right),y:dot(delta,surveyBasis.up),z:dot(delta,surveyBasis.forward),u:point.u??0,v:point.v??0};
    }
    const body=local(primary);
    // Clip optical depth in physical plate units. The main view's avatar
    // cutoff can cross an entire room and must never clip the hologram.
    const surveyNear=clamp(mapZoom*ratio,1,16)/unitsPerMetre;
    const surveyPoint=p=>({x:cx+focalX*p.x/p.z,y:cy-focalY*p.y/p.z,depth:p.z,u:p.u,v:p.v});
    const mark=p=>surveyLens?surveyLens.point(p):p;
    const hand=mark(body.z>=surveyNear?surveyPoint(body):{x:imageX,y:imageY});
    const pixelsPerMetre=focalY/Math.max(body.z,16/unitsPerMetre);
    // Retain one sample when an entire place is smaller than the map marker.
    const ballRadius=Math.max(.65,16*pixelsPerMetre/unitsPerMetre);
    const bodyRadius=anchor?.radius??0;
    const paintPortrait=body.z+16/unitsPerMetre>=surveyNear && ballRadius>.32 && hand.x+ballRadius>0 && hand.x-ballRadius<w &&
      hand.y+ballRadius>0 && hand.y-ballRadius<h && (!hidePortrait || visionPlacement==='auto' && coverage>=4);
    if(paintPortrait)points.push({x:hand.x-ballRadius,y:hand.y-ballRadius},{x:hand.x+ballRadius,y:hand.y+ballRadius});
    const rimWidth=clamp(Math.min(w,h)*.014,4,9),rimPad=Math.ceil(rimWidth/2)+1;
    const left=clamp(Math.floor(Math.min(...points.map(p=>p.x)))-rimPad,0,w-1);
    const top=clamp(Math.floor(minY(points))-rimPad,0,h-1);
    const width=Math.max(1,clamp(Math.ceil(Math.max(...points.map(p=>p.x)))+rimPad,left+1,w)-left);
    const height=Math.max(1,clamp(Math.ceil(maxY(points))+rimPad,top+1,h)-top);
    const quality=levels[detail],full=detail==='full',cap=Math.min(quality.cap,phone && detail==='medium'?480:Infinity,Math.max(w,h));
    // Preserve the housing's sample pitch and grid phase. Allocate only the
    // optical image and three raster pixels for boundary marks and filtering.
    const gridLeft=clamp(Math.floor(apertureLeft)-2,left,left+width-1);
    const gridTop=clamp(Math.floor(apertureTop)-2,top,top+height-1);
    const gridW=Math.max(1,Math.min(left+width,Math.ceil(apertureRight)+2)-gridLeft);
    const gridH=Math.max(1,Math.min(top+height,Math.ceil(apertureBottom)+2)-gridTop);
    const density=Math.min(quality.density,cap/Math.max(gridW,gridH));
    const gridCols=Math.max(1,Math.round(gridW*density)),gridRows=Math.max(1,Math.round(gridH*density));
    const dx=gridCols/gridW,dy=gridRows/gridH;
    const col=clamp(Math.floor((imageLeft-gridLeft)*dx)-3,0,gridCols-1);
    const row=clamp(Math.floor((imageTop-gridTop)*dy)-3,0,gridRows-1);
    const layerW=clamp(Math.ceil((imageRight-gridLeft)*dx)+3,col+1,gridCols)-col;
    const layerH=clamp(Math.ceil((imageBottom-gridTop)*dy)+3,row+1,gridRows)-row;
    const rasterLeft=gridLeft+col/dx,rasterTop=gridTop+row/dy,rasterW=layerW/dx,rasterH=layerH/dy;
    const glassBacking=(follow?(visionPlacement==='auto'?clamp((coverage-2)/2,0,1):0):1)*opacity*.16;
    const state=[primary.x,primary.y,primary.z,primary.yaw,primary.pitch,primary.roll,actorColor,hidePortrait,plainTint,b.right.x,b.right.y,b.right.z,b.up.x,b.up.y,b.up.z,
      b.forward.x,b.forward.y,b.forward.z,b.fov,optics.x,optics.y,optics.offsetX,optics.offsetY,inspection?.yaw,inspection?.pitch,
      w,h,deviceDensity,eye.x,eye.y,eye.z,freeCamera,view,visionPlacement,worldScale,progress,wall,bodyRadius,range,visiblePan,lensCoverage,worldFisheye,projectLens,
      hand?.x,hand?.y,breadth,front,back,b.near,b.far,unitsPerMetre,ratio,opacity,glassBacking,detail,zoom,terrain,terrain?.length,terrainPreview,landmark?.id,landmark?.name,snapshot.secondary?.x,snapshot.secondary?.y,snapshot.secondary?.z];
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
    const paint=v.layer.getContext('2d');
    const useRasterLens=surveyLens && unprojectLens && !v.unreadable && typeof paint.getImageData==='function';
    const geometryLens=useRasterLens?null:surveyLens;
    paint.setTransform(dx,0,0,dy,-gridLeft*dx-col,-gridTop*dy-row);paint.clearRect(rasterLeft,rasterTop,rasterW,rasterH);
    const angle=Math.abs(b.forward.y),alpha=opacity*(.70+.12*angle);
    // The physical housing is viewed through the world lens. Its contents use
    // that same pinhole and optical frame. Map zoom and pan are a uniform
    // image scale and translation, so parallel lines share the world's
    // vanishing points and a turn or roll needs no special handling.
    const xmin=(imageLeft-cx)/focalX,xmax=(imageRight-cx)/focalX;
    const ymin=(cy-imageBottom)/focalY,ymax=(cy-imageTop)/focalY;
    // Signed distances are linear in camera space up to a constant factor.
    // Clip before dividing by depth, including faces that cross the eye.
    const planes=[[0,0,1,-surveyNear],[1,0,-xmin,0],[-1,0,xmax,0],
      [0,1,-ymin,0],[0,-1,ymax,0]];
    const planeDistance=(n,p)=>n[0]*p.x+n[1]*p.y+n[2]*p.z+n[3];
    const projectSurvey=vertices=>vertices.map(p=>p.screen??=surveyPoint(p));
    function intersection(a,b,da,db){
      const t=da/(da-db);
      return {x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,z:a.z+(b.z-a.z)*t,
        u:a.u+(b.u-a.u)*t,v:a.v+(b.v-a.v)*t};
    }
    function clipPlane(vertices,n,lines=false){
      const result=[];
      let a=lines?vertices[0]:vertices.at(-1),da=planeDistance(n,a);
      for(const b of vertices){
        const db=planeDistance(n,b);
        if((da<0)!==(db<0))result.push(intersection(a,b,da,db));
        if(db>=0)result.push(b);
        a=b;da=db;
      }
      return result;
    }
    function bodyPlane(axis,sign=1){
      const n=[dot(axis,surveyBasis.right)*sign,dot(axis,surveyBasis.up)*sign,dot(axis,surveyBasis.forward)*sign,0];
      n[3]=-planeDistance(n,body);
      return n;
    }
    const bearing=bodyPlane(mount.forward),rimPlane=bodyPlane(mount.up,deckHeight>=0?1:-1);
    const scene=[];let rearFaces=0,frontFaces=0,solidOpacityLimit=.82;
    // The upper rim sits in the glass plane. Only the portion of an opaque
    // face on the eye's side of that plane can interrupt the trim.
    const rimCover=[];
    const rimEdges=glass.map((a,i)=>{
      const b=glass[(i+1)%glass.length];
      return {left:Math.min(a.x,b.x)-rimPad,right:Math.max(a.x,b.x)+rimPad,
        top:Math.min(a.y,b.y)-rimPad,bottom:Math.max(a.y,b.y)+rimPad};
    });
    function coverRim(vertices,points){
      let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity;
      for(const {x,y} of points){
        x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);
      }
      const pad=useRasterLens?.09*lensCoverage*Math.max(imageRight-imageLeft,imageBottom-imageTop):0;
      if(!rimEdges.some(e=>x1+pad>=e.left && x0-pad<=e.right && y1+pad>=e.top && y0-pad<=e.bottom))return;
      if(!vertices.some(p=>planeDistance(rimPlane,p)>0))return;
      let face=useRasterLens?surveyLens.path(points):points;
      if(vertices.some(p=>planeDistance(rimPlane,p)<0)){
        face=projectSurvey(clipPlane(vertices,rimPlane));
        if(surveyLens)face=surveyLens.path(face);
      }
      if(face.length>=3)rimCover.push(face);
    }
    function clipCode(p){
      let code=0;
      for(let i=0;i<planes.length;i++)if(planeDistance(planes[i],p)<0)code|=1<<i;
      return code;
    }
    function primitive(vertices,color,edge,texture,lines=false,material,mirrored=false){
      let crossed=0,common=(1<<planes.length)-1;
      for(const p of vertices){
        const code=p.clipCode??=clipCode(p);
        crossed|=code;common&=code;
      }
      if(common)return;
      let cropped=vertices;
      for(let i=0;crossed && i<planes.length;i++){
        if(!(crossed & (1<<i)))continue;
        cropped=clipPlane(cropped,planes[i],lines);
        if(cropped.length<(lines?2:3))return;
      }
      const projected=projectSurvey(cropped);
      if(projected.length<(lines?2:3))return;
      if(material && !lines && material.side!==2){
        const [a,b,c]=projected,area=(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
        if((material.side===0)!==mirrored ? area>=0 : area<=0)return;
      }
      if(cropped.some(q=>planeDistance(bearing,q)<-.001))rearFaces++;
      if(cropped.some(q=>planeDistance(bearing,q)>.001))frontFaces++;
      // Equal-depth faces can sum to different floating-point values as the
      // camera moves. Keep their authored order at subpixel depth differences.
      const depth=projected.reduce((sum,p)=>sum+p.depth,0)/projected.length;
      // A closer solid must leave some of a landmark visible through it on
      // the survey itself. The outer canvas opacity only reveals the main view.
      const opacity=Math.min(material?.opacity??1,material && !texture && !lines ? solidOpacityLimit : 1);
      const points=geometryLens?geometryLens.path(projected,!lines):projected;
      if(!lines && material && !material.transparent && (material.opacity??1)===1)coverRim(cropped,points);
      scene.push({points,color,edge,texture,texturePoints:texture && projected,curved:points.length>projected.length,
        lines,opacity,depthKey:Math.round(depth*1e6)});
    }
    const primitiveBudget=detail==='medium'?(phone?1600:2600):quality.primitives;
    const terrainBudget=Math.floor(primitiveBudget*.4);
    // An axis-aligned solid can cross the aperture with every corner outside.
    // Test its support against each frustum plane in world coordinates.
    const worldPlanes=planes.map(([x,y,z])=>['x','y','z'].map(k=>x*surveyBasis.right[k]+y*surveyBasis.up[k]+z*surveyBasis.forward[k]));
    function inVolume(s){
      const center=local(s);
      return planes.every((n,i)=>{
        const [x,y,z]=worldPlanes[i];
        const extent=(Math.abs(x)*s.w+Math.abs(y)*s.h+Math.abs(z)*s.d)/2;
        return planeDistance(n,center)>=-extent;
      });
    }
    const mesh=plateauShapes(terrain,unitsPerMetre,projector,terrainPreview);
    const {plates,plateTests,branchTests}=surveyTerrain(mesh,inVolume);
    const distanceSq=s=>(s.x-primary.x)**2+(s.y-primary.y)**2+(s.z-primary.z)**2;
    const nearest=items=>items.sort((a,b)=>distanceSq(a)-distanceSq(b));
    // Nearby cabinet pieces must not spend the entire terrain budget.
    // The unfolded map shows routes across its full footprint at low detail.
    // Enclose the hologram rays from their own near plane to infinity.
    // The forward world's vision wall and its camera far plane are independent.
    const bounds={min:{},max:{}};
    for(const k of ['x','y','z']){
      let lowRay=Infinity,highRay=-Infinity;
      for(const x of [xmin,xmax])for(const y of [ymin,ymax]){
        const ray=x*surveyBasis.right[k]+y*surveyBasis.up[k]+surveyBasis.forward[k];
        lowRay=Math.min(lowRay,ray);highRay=Math.max(highRay,ray);
      }
      const low=surveyBasis.eye[k]+surveyNear*unitsPerMetre*lowRay;
      const high=surveyBasis.eye[k]+surveyNear*unitsPerMetre*highRay;
      const pad=32*Number.EPSILON*(1+Math.abs(low)+Math.abs(high));
      bounds.min[k]=lowRay<0?-Infinity:low-pad;
      bounds.max[k]=highRay>0?Infinity:high+pad;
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
      }else if(!overviewTerrain || !s.model?.userData?.nookTrackCell)props.push(s);
    }
    let triangles=0,models=0;
    // The spiral and nook runs can be thinner than a map texel. Their real
    // end-to-end path stays continuous even outside the solid-face budget.
    if(overviewTerrain)for(const s of plates){
      if(!s.ribbon)continue;
      preparePlate(s,unitsPerMetre,projector);
      const top=s.corners.slice(4);
      const midpoint=(a,b)=>local({x:(a.x+b.x)/2,y:(a.y+b.y)/2,z:(a.z+b.z)/2});
      primitive([midpoint(top[0],top[3]),midpoint(top[1],top[2])],s.edge,null,null,true);
    }
    // At ordinary zoom use the actual paving, including clipped slab edges,
    // checker materials and facade cutouts. Admit an entire plate together.
    // Wide surveys keep their complete low-cost terrain footprint.
    const samples=[];
    let terrainCost=0;
    for(const plate of nearest(overviewTerrain?plates.filter(s=>!s.ribbon):plates)){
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
      preparePlate(plate,unitsPerMetre,projector);
      samples.push({s:plate});
    }
    const visibleProps=nearest(props);
    const subpixels=new Map();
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
          const {right,up}=surveyBasis;
          return local({x:center.x+right.x*rx+up.x*ry,y:center.y+right.y*rx+up.y*ry,
            z:center.z+right.z*rx+up.z*ry,u,v});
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
        if(!snapshot.cabinetHologram)continue;
        const ray=surveyBasis.forward;
        const nearSide=local(s).z-(Math.abs(ray.x)*s.w+Math.abs(ray.y)*s.h+Math.abs(ray.z)*s.d)/2;
        const span=density*focalY*Math.max(s.w,s.h,s.d)/Math.max(surveyNear,nearSide);
        if(span<.65){
          // Subpixel objects share one raster sample per cell. Retain the
          // nearest color without projecting a distant object's entire mesh.
          const point=local(s);
          if(!clipCode(point)){
            const flat=surveyPoint(point),pixel=geometryLens?geometryLens.point(flat):flat;
            const key=Math.floor((pixel.x-gridLeft)*dx)+','+Math.floor((pixel.y-gridTop)*dy);
            const old=subpixels.get(key);
            if(!old || point.z<old.depth){
              const color=root.material?.color;
              subpixels.set(key,{pixel,depth:point.z,depthKey:Math.round(point.z*1e6),opacity:.65,
                color:color?.isColor?'#'+color.getHexString():projector.ink.block});
            }
          }
          continue;
        }
        // After the detail budget fills, project a coarse topology of every
        // remaining visible mesh. Shared geometry caches the coarse variant.
        const coarse=triangles>=primitiveBudget;
        const partLimit=coarse?12:s.cabinet && detail!=='low' && span>=(phone?48:32)?Math.max(512,quality.perMesh):
          Math.min(quality.perMesh,span<12?48:phone && span<48?96:Infinity);
        const model=terrainModel??snapshot.cabinetHologram(root,unitsPerMetre,partLimit);
        models++;
        for(const part of model.parts){
          const {step,indices,material}=part;
          const cost=indices.length/step;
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
    for(const sample of subpixels.values())scene.push(sample);
    scene.sort((a,b)=>b.depthKey-a.depthKey);
    paint.lineJoin='round';
    // Tiny projected faces are often smaller than a single survey texel.
    // Keep their authored painter order, including translucent rear faces,
    // without issuing a native Canvas path per triangle in a dense survey.
    const tiles=scene.length>=900 && layerW*layerH<=262144 && !full &&
      typeof paint.createImageData==='function' && rasterPainter(v,canvas.ownerDocument,paint,layerW,layerH,rasterLeft,rasterTop,dx,dy);
    let lastPaint,lastAlpha;
    for(const item of scene){
      const {points,color,edge,texture,lines}=item;
      if(tiles){
        if(!texture && tiles.draw(item))continue;
        tiles.flush();
      }
      if(lastAlpha!==item.opacity)paint.globalAlpha=lastAlpha=item.opacity;
      if(item.pixel){
        if(lastPaint!==color)paint.fillStyle=lastPaint=color;
        paint.fillRect(item.pixel.x,item.pixel.y,1/dx,1/dy);
        continue;
      }
      if(lines){line(paint,points,color,Math.max(.85,1/dx));continue;}
      paint.beginPath();paint.moveTo(points[0].x,points[0].y);
      for(let i=1;i<points.length;i++)paint.lineTo(points[i].x,points[i].y);
      paint.closePath();
      const tw=texture && (texture.image.videoWidth || texture.image.width),th=texture && (texture.image.videoHeight || texture.image.height);
      if(tw && th){
        const tex=item.texturePoints.map(p=>({...p,u:p.u*tw,v:(1-p.v)*th}));
        const patch=(image,a,b,c)=>texture.paint(paint,image,a,b,c);
        for(let j=1;j<tex.length-1;j++){
          if(geometryLens)geometryLens.texture(patch,texture.image,tex[0],tex[j],tex[j+1]);
          else patch(texture.image,tex[0],tex[j],tex[j+1]);
        }
        lastPaint=lastAlpha=undefined;
      }else {
        if(lastPaint!==color)paint.fillStyle=lastPaint=color;
        paint.fill();
      }
      if(edge){paint.strokeStyle=edge;paint.lineWidth=full?1:Math.max(1,1/dx*.56);paint.stroke();}
    }
    if(tiles){
      tiles.flush();
      paint.globalAlpha=scene[scene.length-1].opacity;
    }
    function locationOnMap(point,warp=true){
      if(!finite(point))return null;
      const p=local(point);
      if(clipCode(p))return null;
      const flat=surveyPoint(p),at=warp?mark(flat):flat;
      return at.x>=0 && at.x<=w && at.y>=0 && at.y<=h?at:null;
    }
    const secondary=locationOnMap(snapshot.secondary,!useRasterLens);
    if(secondary){
      paint.fillStyle=projector.ink.observer;
      paint.fillRect(secondary.x-2/dx,secondary.y-2/dy,4/dx,4/dy);
    }
    paint.globalAlpha=1;
    let opticalLayer=v.layer;
    if(useRasterLens){
      try{
        opticalLayer=warpedRaster(v,canvas.ownerDocument,paint,unprojectLens,lensCoverage,
          (imageLeft-rasterLeft)*dx,(imageTop-rasterTop)*dy,(imageRight-imageLeft)*dx,(imageBottom-imageTop)*dy);
      }catch(error){
        if(error.name!=='SecurityError')throw error;
        // A cross-origin live texture can forbid readback. Project its mesh
        // directly so every marker and surface still uses the selected lens.
        v.unreadable=true;v.state=null;
        return drawHousing(canvas,snapshot,arguments[2]);
      }
    }
    const sx=outW/width,sy=outH/height;
    ctx.setTransform(sx,0,0,sy,-left*sx,-top*sy);ctx.clearRect(left,top,width,height);
    ctx.globalAlpha=1;
    // Screen-space bevel thickness follows the glass all the way to edge-on.
    function fill(points,color,alpha){
      if(points.length<3)return;
      ctx.globalAlpha=alpha;ctx.fillStyle=color;ctx.beginPath();
      ctx.moveTo(points[0].x,points[0].y);
      for(const p of points.slice(1))ctx.lineTo(p.x,p.y);
      ctx.closePath();ctx.fill();ctx.globalAlpha=1;
    }
    function drawGlass(){
      if(shell)return;
      if(deckHeight<0){fill(glass,projector.casing.base,.16);return;}
      // At wide automatic zoom, darken only the glass underneath the survey.
      // Its backing follows the selected opacity even when it fills the screen.
      if(glassBacking>0)fill(glass,'#070b10',glassBacking);
    }
    const maskTrim=rimCover.length>0 && opacity>0;
    if(!maskTrim){
      drawGlass();
      for(const side of sides)fill(side,projector.casing.wall,.64);
    }
    if(!shell && glass.length>=2){
      ctx.lineJoin='round';
      ctx.beginPath();ctx.moveTo(glass[0].x,glass[0].y);
      for(const p of glass.slice(1))ctx.lineTo(p.x,p.y);
      ctx.closePath();
      ctx.strokeStyle=projector.casing.base;ctx.lineWidth=rimWidth;ctx.stroke();
      ctx.strokeStyle=projector.casing.wall;ctx.lineWidth=rimWidth*.65;ctx.stroke();
      ctx.strokeStyle=projector.casing.lip;ctx.lineWidth=Math.max(1,rimWidth*.18);ctx.stroke();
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
      ctx.restore();
    }
    // The physical grip can tip or roll independently of the optical image.
    // Its oblique outline must never remove a corner of the rendered scene.
    ctx.save();ctx.beginPath();ctx.rect(apertureLeft,apertureTop,apertureRight-apertureLeft,apertureBottom-apertureTop);ctx.clip();
    ctx.imageSmoothingEnabled=true;ctx.globalAlpha=alpha;
    ctx.drawImage(opticalLayer,rasterLeft,rasterTop,rasterW,rasterH);ctx.globalAlpha=1;
    // A place symbol survives after its physical footprint becomes too
    // small to identify. Its leader follows the true survey coordinates.
    // More distant ground and observers keep their full zoom range.
    let placeSymbol=null;
    if(landmark && visionPlacement==='auto' && coverage>=4){
      const slab=mesh.byId.get(landmark.id);
      const at=locationOnMap(slab);
      if(at){
        preparePlate(slab,unitsPerMetre,projector);
        const footprint=projectSurvey(slab.corners.slice(4).map(local)).map(mark);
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
      globalThis.drawGravyAvatar?.(ctx,hand.x,hand.y,ballRadius,surveyBasis,primary,actorColor,false,plainTint,alpha);
    }
    // A remote observation may project inside the persistent portrait or
    // its place label at this scale. Keep its dot at the actual location.
    if(placeSymbol && secondary){
      const dot=useRasterLens?mark(secondary):secondary;
      ctx.fillStyle=projector.ink.observer;
      ctx.fillRect(dot.x-2,dot.y-2,4,4);
    }
    ctx.restore();
    const socketPoint=cameraPoint(projector.socket.position);
    const flatSocket=!shell && socketPoint.z>=near?screen(socketPoint):null;
    const socket=flatSocket && worldLens?worldLens.point(flatSocket):flatSocket;
    const position=hand;
    v.placement={x:position.x,y:position.y,radius:Math.max(ballRadius+4,Math.min(gridW,gridH)/2),ballRadius,progress,range,width,height,placeSymbol,
      fisheye:surveyLens?lensCoverage:0,pan:visiblePan,panStops:[topStop,bottomStop],emerging:shell || follow && nearMap<1,
      aperture:shell?'body':'deck',pixelsPerMetre,imageX,imageY,imageScale,nearMetres:surveyNear,
      worldScale,inverted:b.up.y<0,planeY:base.y,detail,opacity,physicalScale:gain,coverage,visionPlacement,visionOpacity:1,pupil,rearFaces,frontFaces,opticalPitch:Math.asin(clamp(b.forward.y,-1,1)),
      lockPoint:socket&&{...socket,radius:4},angleOpacity:alpha,modelCount:models,modelPrimitives:triangles,
      rasterWidth:layerW,rasterHeight:layerH,plateTests,branchTests,frame:frame.map(q=>[q.x,q.y]),
      hitRegion:frame.length>=3?'polygon('+frame.map(p=>p.x.toFixed(2)+'px '+p.y.toFixed(2)+'px').join(',')+')':'inset(50%)'};
  }
  const surveyColors=new Map();
  function surveyRGBA(style){
    if(surveyColors.has(style))return surveyColors.get(style);
    let rgba;
    if(/^#[\da-f]{6}$/i.test(style)){
      const rgb=parseInt(style.slice(1),16);
      rgba=[rgb>>>16,(rgb>>>8)&255,rgb&255,1];
    }else if(/^#[\da-f]{3}$/i.test(style)){
      const rgb=parseInt(style.slice(1),16);
      rgba=[(rgb>>>8)*17,((rgb>>>4)&15)*17,(rgb&15)*17,1];
    }else{
      const match=/^rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)$/i.exec(style);
      if(match)rgba=[+match[1],+match[2],+match[3],match[4]===undefined?1:+match[4]];
    }
    if(surveyColors.size>=4096)surveyColors.clear();
    surveyColors.set(style,rgba);
    return rgba;
  }
  function rasterPainter(view,document,context,width,height,left,top,dx,dy){
    const layer=view.flatLayer??=document.createElement('canvas');
    if(layer.width!==width)layer.width=width;
    if(layer.height!==height)layer.height=height;
    const bitmap=layer.getContext('2d');
    if(!bitmap || typeof bitmap.createImageData!=='function' || typeof bitmap.putImageData!=='function')return null;
    const image=bitmap.createImageData(width,height),data=image.data;
    let dirty=false,dirtyLeft=width,dirtyRight=0,dirtyTop=height,dirtyBottom=0;
    let xs=[],ys=[],minX,maxX,minY,maxY;
    // Round joins share coverage at corners. Accumulate once per path to
    // preserve source alpha where two edges meet.
    const count=width*height;
    if(!view.coverageRows || view.coverageRows.length<width)view.coverageRows=new Float32Array(width);
    if(!view.strokePixels || view.strokePixels.length<count){
      const capacity=4096*Math.ceil(count/4096);
      view.strokePixels=new Int32Array(capacity);view.strokeAlpha=new Uint8Array(capacity);
    }
    const coverage=view.coverageRows,touched=view.strokePixels,strokeMask=view.strokeAlpha;
    function blend(pixel,color,alpha){
      if(alpha<=0)return;
      const i=pixel*4,behind=(1-alpha)*data[i+3]/255,out=alpha+behind;
      const weight=alpha/out;
      data[i]+=weight*(color[0]-data[i]);
      data[i+1]+=weight*(color[1]-data[i+1]);
      data[i+2]+=weight*(color[2]-data[i+2]);
      data[i+3]=255*out;
    }
    function fill(color,opacity){
      // A face wholly inside one texel has exact coverage given by its area.
      const cellX=Math.floor(minX),cellY=Math.floor(minY);
      if(maxX<=cellX+1 && maxY<=cellY+1){
        if(cellX>=0 && cellX<width && cellY>=0 && cellY<height){
          let twiceArea=0;
          for(let i=1;i+1<xs.length;i++)twiceArea+=(xs[i]-xs[0])*(ys[i+1]-ys[0])-(xs[i+1]-xs[0])*(ys[i]-ys[0]);
          blend(cellY*width+cellX,color,opacity*Math.min(1,Math.abs(twiceArea)*.5));
        }
        return;
      }
      const start=Math.max(0,Math.floor(minY)),stop=Math.min(height,Math.ceil(maxY));
      for(let y=start;y<stop;y++){
        const lo=Math.max(minY,y),hi=Math.min(maxY,y+1),weight=(hi-lo)/4;
        let startX=width,endX=-1;
        for(let sample=0;sample<4;sample++){
          const at=lo+(sample+.5)*weight;
          let a=Infinity,b=-Infinity;
          for(let i=0,j=xs.length-1;i<xs.length;j=i++){
            if((ys[i]>at)===(ys[j]>at))continue;
            const x=xs[i]+(xs[j]-xs[i])*(at-ys[i])/(ys[j]-ys[i]);
            a=Math.min(a,x);b=Math.max(b,x);
          }
          if(a>=b)continue;
          const first=Math.max(0,Math.floor(a)),last=Math.min(width-1,Math.ceil(b)-1);
          startX=Math.min(startX,first);endX=Math.max(endX,last);
          for(let x=first;x<=last;x++)coverage[x]+=(Math.min(x+1,b)-Math.max(x,a))*weight;
        }
        for(let x=startX;x<=endX;x++){
          blend(y*width+x,color,opacity*coverage[x]);coverage[x]=0;
        }
      }
    }
    function stroke(color,opacity,radius,closed){
      let count=0;
      const reach=radius+.5;
      for(let i=closed?0:1;i<xs.length;i++){
        const j=(i+xs.length-1)%xs.length,ax=xs[j],ay=ys[j],bx=xs[i],by=ys[i];
        const vx=bx-ax,vy=by-ay,norm=vx*vx+vy*vy;
        if(!norm)continue;
        const start=Math.max(0,Math.floor(Math.min(ay,by)-reach)),end=Math.min(height,Math.ceil(Math.max(ay,by)+reach));
        for(let y=start;y<end;y++){
          const cy=y+.5;
          let l=ax,r=bx;
          if(vy){
            l=ax+vx*clamp((cy-reach-ay)/vy,0,1);r=ax+vx*clamp((cy+reach-ay)/vy,0,1);
          }
          const first=Math.max(0,Math.floor(Math.min(l,r)-reach)),last=Math.min(width,Math.ceil(Math.max(l,r)+reach));
          for(let x=first;x<last;x++){
            const rx=x+.5-ax,ry=cy-ay,t=(rx*vx+ry*vy)/norm;
            if(!closed && (t<0 || t>1))continue;
            const u=clamp(t,0,1),sx=rx-u*vx,sy=ry-u*vy,sq=sx*sx+sy*sy;
            if(sq>=reach*reach)continue;
            const alpha=Math.min(255,Math.round(255*(reach-Math.sqrt(sq))));
            const index=y*width+x;
            if(alpha>strokeMask[index]){
              if(!strokeMask[index])touched[count++]=index;
              strokeMask[index]=alpha;
            }
          }
        }
      }
      for(let i=0;i<count;i++){
        const pixel=touched[i];blend(pixel,color,opacity*strokeMask[pixel]/255);strokeMask[pixel]=0;
      }
    }
    function draw(item){
      const color=surveyRGBA(item.color),edge=item.edge && surveyRGBA(item.edge);
      if(!color || item.edge && !edge)return false;
      // The span rasterizer assumes convex faces. An optically bent edge can
      // introduce a concavity that the native winding-rule fill preserves.
      if(item.curved && !item.lines)return false;
      if(item.pixel){
        const x=(item.pixel.x-left)*dx,y=(item.pixel.y-top)*dy;
        xs=[x,x+1,x+1,x];ys=[y,y,y+1,y+1];minX=x;maxX=x+1;minY=y;maxY=y+1;
      }else{
        xs.length=ys.length=item.points.length;minX=minY=Infinity;maxX=maxY=-Infinity;
        for(let i=0;i<item.points.length;i++){
          const x=xs[i]=(item.points[i].x-left)*dx;minX=Math.min(minX,x);maxX=Math.max(maxX,x);
          const y=ys[i]=(item.points[i].y-top)*dy;minY=Math.min(minY,y);maxY=Math.max(maxY,y);
        }
      }
      // Leave large surfaces on the native rasterizer. The CPU path wins
      // on the high count of small projected faces in a distant survey.
      if((maxX-minX)*(maxY-minY)>16384)return false;
      const radius=(item.lines?Math.max(.85,1/dx):Math.max(1,.56/dx))*(dx+dy)/4;
      const margin=item.lines || edge?radius+.5:0;
      dirty=true;dirtyLeft=Math.min(dirtyLeft,minX-margin);dirtyRight=Math.max(dirtyRight,maxX+margin);
      dirtyTop=Math.min(dirtyTop,minY-margin);dirtyBottom=Math.max(dirtyBottom,maxY+margin);
      if(item.lines){stroke(color,color[3]*item.opacity,radius,false);return true;}
      fill(color,color[3]*item.opacity);
      if(edge)stroke(edge,edge[3]*item.opacity,radius,true);
      return true;
    }
    // Compose each consecutive run before the next live texture. Keep the
    // native canvas write-only even when a texture comes from another origin.
    function flush(){
      if(!dirty)return;
      const x=clamp(Math.floor(dirtyLeft),0,width),y=clamp(Math.floor(dirtyTop),0,height);
      const w=clamp(Math.ceil(dirtyRight),0,width)-x,h=clamp(Math.ceil(dirtyBottom),0,height)-y;
      if(w>0 && h>0){
        bitmap.putImageData(image,0,0,x,y,w,h);
        context.save();context.setTransform(1,0,0,1,0,0);context.globalAlpha=1;
        context.drawImage(layer,x,y,w,h,x,y,w,h);context.restore();
        for(let row=y;row<y+h;row++)data.fill(0,4*(row*width+x),4*(row*width+x+w));
      }
      dirty=false;dirtyLeft=width;dirtyRight=0;dirtyTop=height;dirtyBottom=0;
    }
    return {draw,flush};
  }
  function placement(canvas){return !canvas?.hidden && views.get(canvas)?.placement || null;}
  // Kept for lens and scope clients. World visibility is independent of the map.
  function visionOpacity(){return 1;}
  function draw(canvas,snapshot,options={}){
    drawHousing(canvas,snapshot,options);
    return placement(canvas)??{visionOpacity:1};
  }
  return Object.freeze({draw,hide,placement,visionOpacity,overviewRatio,setSize,setOpacity,setDetail,get size(){return size;},get opacity(){return opacity;},get detail(){return detail;}});
})();
