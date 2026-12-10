// The display camera projects the geometry admitted by the minimap source viewpoints.
// Both renderers supply identical world coordinates, optical axes and projection.
globalThis.ObservationMap=(()=>{
  const modes=['cinematic','second','projection'];
  const layers=[
    {label:'Both views',normal:1,hologram:.74},
    {label:'Bright hologram',normal:.42,hologram:1},
    {label:'Bright regular view',normal:1,hologram:.32},
    {label:'Hologram only',normal:0,hologram:1},
    {label:'Regular view only',normal:1,hologram:0}
  ];
  let mode='cinematic',automatic=true,visibility=0;
  const sizes=['small','medium','large'];
  let size='large';
  try{const saved=globalThis.localStorage?.getItem('max.minimap-display-size');if(sizes.includes(saved))size=saved;}catch{}
  function setSize(value){
    if(!sizes.includes(value))return;
    size=value;
    try{globalThis.localStorage?.setItem('max.minimap-display-size',value);}catch{}
  }
  function select(value){
    if(!modes.includes(value))return;
    mode=value;automatic=false;
  }
  function moved(){
    if(!automatic)return false;
    automatic=false;mode='second';return true;
  }
  const dot=(a,b)=>a.x*b.x+a.y*b.y+a.z*b.z;
  const difference=(a,b)=>({x:a.x-b.x,y:a.y-b.y,z:a.z-b.z});
  function cameraFor(snapshot,projection,angle=0,unit=29){
    let basis=snapshot.cameraBasis;
    if(!basis)return null;
    // Follow and first person share a close camera stop. Past the stop both
    // images use the same complete optical frame, including pitch and bank.
    if(!projection && basis.secondEye)basis={...basis,eye:basis.secondEye};
    if(!angle)return basis;
    const cos=Math.cos(angle),sin=Math.sin(angle);
    const rotate=({x,y,z})=>({x:x*cos+z*sin,y,z:z*cos-x*sin});
    const pivot={x:snapshot.primary.x*unit,y:snapshot.primary.y*unit,z:snapshot.primary.z*unit};
    const offset=rotate(difference(basis.eye,pivot));
    return {...basis,eye:{x:pivot.x+offset.x,y:pivot.y+offset.y,z:pivot.z+offset.z},
      right:rotate(basis.right),up:rotate(basis.up),forward:rotate(basis.forward)};
  }
  function makeLens(b,w,h,unit){
    const {eye,right,up,forward,projection:p}=b;
    const fy=h*.5*p.y,fx=w*.5*p.x;
    const cx=w*.5*(1-p.offsetX),cy=h*.5*(1+p.offsetY);
    const inMetres={x:eye.x/unit,y:eye.y/unit,z:eye.z/unit};
    const near=.035;
    function camera(point){
      const offset=difference(point,inMetres);
      const x=dot(offset,right),y=dot(offset,up),z=dot(offset,forward);
      const code=(z<near?1:0)|(cx*z+fx*x<0?2:0)|((w-cx)*z-fx*x<0?4:0)|
        (cy*z-fy*y<0?8:0)|((h-cy)*z+fy*y<0?16:0);
      return {x,y,z,code};
    }
    function screen(v){return v.screen??={x:cx+fx*v.x/v.z,y:cy-fy*v.y/v.z};}
    const planes=[p=>p.z-near,p=>cx*p.z+fx*p.x,p=>(w-cx)*p.z-fx*p.x,
      p=>cy*p.z-fy*p.y,p=>(h-cy)*p.z+fy*p.y];
    function clip(points,line){
      let anyOutside=0,commonOutside=31;
      for(const p of points){anyOutside|=p.code;commonOutside&=p.code;}
      if(!anyOutside || commonOutside)return commonOutside?[]:points;
      let poly=points;
      for(const distance of planes){
        let previous=poly[poly.length-1],a=distance(previous);
        const ds=poly.map(distance);
        if(ds.every(d=>d>=0))continue;
        if(ds.every(d=>d<0))return [];
        const next=[];
        for(let i=0;i<poly.length;i++){
          const current=poly[i],b=ds[i];
          if((a<0)!==(b<0) && (!line || i)){
            const t=a/(a-b);
            next.push({x:previous.x+(current.x-previous.x)*t,y:previous.y+(current.y-previous.y)*t,z:previous.z+(current.z-previous.z)*t});
          }
          if(b>=0)next.push(current);
          previous=current;a=b;
        }
        poly=next;
      }
      return poly;
    }
    function visible(center,radius){
      if(center.z+radius<near)return false;
      // An enlarged camera cone cheaply rejects an entire model before selecting LOD.
      const extent=Math.max(near,center.z+radius);
      return center.x+radius>=-cx*extent/fx && center.x-radius<=(w-cx)*extent/fx &&
        center.y+radius>=-(h-cy)*extent/fy && center.y-radius<=cy*extent/fy;
    }
    function bounds(c,r){
      const z0=Math.max(near,c.z-r),z1=Math.max(z0,c.z+r);
      const projectMin=(v,f,origin)=>origin+f*v/(v<0?z0:z1);
      const projectMax=(v,f,origin)=>origin+f*v/(v>0?z0:z1);
      return [projectMin(c.x-r,fx,cx),projectMin(-c.y-r,fy,cy),
        projectMax(c.x+r,fx,cx),projectMax(-c.y+r,fy,cy)];
    }
    return {camera,screen,clip,visible,bounds,fy};
  }
  // Only fully covered cells accumulate depth layers. Gaps, silhouettes,
  // lines and portrait transparency cannot hide geometry farther down a ray.
  // Seven 42%-opaque sheets transmit about 2% of a broad face. In the
  // courtyard removal replay, retaining two sheets preserved fine outlines.
  const layerLimit=7,fineLayers=2;
  function coverageBuffer(width,height){
    const cell=4,cols=Math.ceil(width/cell),rows=Math.ceil(height/cell);
    const counts=new Uint8Array(cols*rows),lastDepth=new Float64Array(cols*rows),fineDepth=new Float64Array(cols*rows);
    const source=new Int32Array(cols*rows).fill(-1);
    let saturated=0;
    function hidden(box,near){
      if(!saturated)return false;
      const fine=box[2]-box[0]<16 && box[3]-box[1]<16;
      const limit=fine?fineLayers:layerLimit,depth=fine?fineDepth:lastDepth;
      const left=Math.max(0,Math.floor((box[0]-1)/cell)),right=Math.min(cols-1,Math.floor((box[2]+1)/cell));
      const top=Math.max(0,Math.floor((box[1]-1)/cell)),bottom=Math.min(rows-1,Math.floor((box[3]+1)/cell));
      for(let y=top;y<=bottom;y++)for(let x=left;x<=right;x++){
        const i=y*cols+x;
        if(counts[i]<limit || depth[i]>=near)return false;
      }
      return true;
    }
    function cover(points,box,far,order){
      // Prove coverage at all four corners, leaving an antialiasing margin.
      const left=Math.max(0,Math.ceil((box[0]+.5)/cell)),right=Math.min(cols,Math.floor((box[2]-.5)/cell));
      const top=Math.max(0,Math.ceil((box[1]+.5)/cell)),bottom=Math.min(rows,Math.floor((box[3]-.5)/cell));
      if(left>=right || top>=bottom)return;
      // Each edge is a half-plane. Intersect horizontal intervals once
      // per row instead of testing every corner of every covered cell.
      for(let y=top;y<bottom;y++){
        let lo=left,hi=right-1;
        for(let i=0,j=points.length-1;i<points.length;j=i++){
          const p=points[j],q=points[i],a=p.y-q.y,b=q.x-p.x;
          const k=b*(y*cell-p.y)-a*p.x+Math.min(a,0)*cell+Math.min(b,0)*cell-(Math.abs(a)+Math.abs(b))*.5;
          if(a>0)lo=Math.max(lo,Math.ceil(-k/(a*cell)));
          else if(a<0)hi=Math.min(hi,Math.floor(-k/(a*cell)));
          else if(k<0){hi=-1;break;}
        }
        for(let i=y*cols+lo,end=y*cols+hi;i<=end;i++){
          if(counts[i]>=layerLimit || source[i]===order)continue;
          source[i]=order;
          lastDepth[i]=Math.max(lastDepth[i],far);
          if(++counts[i]===fineLayers){fineDepth[i]=lastDepth[i];saturated++;}
        }
      }
    }
    return {hidden,cover,get occupied(){return saturated>0;}};
  }
  const faces=[[0,1,2,3],[4,7,6,5],[0,4,5,1],[1,5,6,2],[2,6,7,3],[3,7,4,0]];
  const empty=Object.freeze([]),terrainCache=new WeakMap();
  const previousFrames=new WeakMap();
  function slab(p,unit){
    if(!p.drifting && terrainCache.has(p))return terrainCache.get(p);
    const corners=p.corners??[[p.minX,p.minZ],[p.maxX,p.minZ],[p.maxX,p.maxZ],[p.minX,p.maxZ]];
    const top=corners.map(([x,z],i)=>{
      const floor=p.nookTrack?p.nookTrack[i===0 || i===3?'from':'to'][1]:p.floor+
        (p.gradeX||0)*(x-p.minX)/(p.maxX-p.minX||1)+(p.gradeZ||0)*(z-p.minZ)/(p.maxZ-p.minZ||1);
      return {x:x/unit,y:-floor/unit,z:z/unit};
    });
    const points=[...top,...top.map(v=>({...v,y:v.y-(p.thickness||0)/unit}))];
    const center=points.reduce((s,v)=>({x:s.x+v.x/8,y:s.y+v.y/8,z:s.z+v.z/8}),{x:0,y:0,z:0});
    const radius=Math.max(...points.map(v=>Math.hypot(v.x-center.x,v.y-center.y,v.z-center.z)));
    const winding=(top[1].x-top[0].x)*(top[2].z-top[0].z)-(top[1].z-top[0].z)*(top[2].x-top[0].x);
    const sample={center,radius,points,side:Math.sign(winding)};
    if(!p.drifting)terrainCache.set(p,sample);
    return sample;
  }
  const swatches=new Map();
  function swatch(value){
    if(swatches.has(value))return swatches.get(value);
    let rgb=typeof value==='number'?value:parseInt(String(value).replace('#',''),16);
    if(!Number.isFinite(rgb))rgb=0x62adb2;
    const r=Math.round(25+.57*((rgb>>16)&255)),g=Math.round(64+.69*((rgb>>8)&255)),b=Math.round(65+.67*(rgb&255));
    const color='rgb('+r+','+g+','+b+')';swatches.set(value,color);return color;
  }
  function meshLimit(pixels){return pixels>=160?384:pixels>=64?128:pixels>=20?48:24;}
  function draw(canvas,snapshot,{viewport,projection=false,readSolids,terrain=empty,terrainPreview=empty,terrainColor,unitsPerMetre:unit=29,
      actorColor,plainTint=false,hidePortrait=false,normal=1,time,selection,angle=0}={}){
    if(!snapshot?.primary || !snapshot.cameraBasis || !viewport?.width || !viewport.height){hide(canvas);return;}
    const {width,height}=viewport;
    let basis=cameraFor(snapshot,projection,angle,unit);
    if(selection && !projection){
      const p=basis.projection,x=p.y*height/width;
      basis={...basis,projection:{...p,x,offsetX:p.offsetX*(x/p.x)}};
    }
    let cap=640,record;
    if(Number.isFinite(time)){
      const a=snapshot.primary,p=basis.projection;
      const layout=[width,height,projection,actorColor,plainTint,hidePortrait,terrain,terrainPreview,terrain?.length,terrainColor,selection?.revision,angle,
        p.x,p.y,p.offsetX,p.offsetY,basis.right.x,basis.right.y,basis.right.z,basis.up.x,basis.up.y,basis.up.z];
      const pose=[basis.eye.x,basis.eye.y,basis.eye.z,
        a.x,a.y,a.z,a.yaw,a.pitch,a.roll];
      const prev=previousFrames.get(canvas);
      const sameLayout=prev && !canvas.hidden && layout.every((value,i)=>value===prev.layout[i]);
      const same=sameLayout && pose.every((value,i)=>value===prev.pose[i]);
      if(same && (selection || time-prev.time<100))return {visionOpacity:normal,drawn:0};
      // Reuse a costly panel during a small translation only while its optical
      // axes match. Turning either pane must update the landmark bearing.
      if(sameLayout && !projection && prev.cost>12 && time-prev.time<50 &&
        Math.hypot(basis.eye.x-prev.eye.x,basis.eye.y-prev.eye.y,basis.eye.z-prev.eye.z)<unit*.4 &&
        Math.hypot(a.x-prev.actor.x,a.y-prev.actor.y,a.z-prev.actor.z)<.4){
        return {visionOpacity:normal};
      }
      // Moving eyes keep a fresh, registered frame. When the preceding
      // survey used a frame's paint budget, reduce only its raster and
      // projected LOD. Restore the full survey as soon as the eye settles.
      if(prev && !same && !canvas.hidden && time-prev.time<250){
        const cost=prev.cost;
        cap=cost>12?Math.max(320,prev.cap-160):cost<4?Math.min(640,prev.cap+80):prev.cap;
      }
      record={layout,pose,time,cap,cost:0,eye:{...basis.eye},actor:{x:a.x,y:a.y,z:a.z}};
      previousFrames.set(canvas,record);
    }
    const started=performance.now();
    const density=Math.min(1,cap/Math.max(width,height));
    const w=Math.max(1,Math.round(width*density)),h=Math.max(1,Math.round(height*density));
    if(canvas.width!==w)canvas.width=w;
    if(canvas.height!==h)canvas.height=h;
    const ctx=canvas.getContext('2d');
    canvas.hidden=false;
    ctx.clearRect(0,0,w,h);
    const lens=makeLens(basis,w,h,unit);
    const queue=[],candidates=[],coverage=coverageBuffer(w,h);
    const portraitMasks=new Map();
    let skippedModels=0,skippedFaces=0,sourceOrder=0;
    function primitive(points,color,line=false,edge=false,side=0,opacity=1,occludes=true,portrait){
      const clipped=lens.clip(points,line);
      if(clipped.length<(line?2:3))return;
      const projected=clipped.map(lens.screen);
      let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity,z0=Infinity,z1=-Infinity;
      for(let i=0;i<projected.length;i++){
        const {x,y}=projected[i],z=clipped[i].z;
        x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);
        z0=Math.min(z0,z);z1=Math.max(z1,z);
      }
      const box=[x0,y0,x1,y1];
      if(coverage.hidden(box,z0)){skippedFaces++;return;}
      if(!line){
        let area=0;
        for(let i=0,j=projected.length-1;i<projected.length;j=i++)area+=projected[j].x*projected[i].y-projected[i].x*projected[j].y;
        if(Math.abs(area)<(cap<640?1.5:.6) || side && side*area<=0)return;
        if(area<0)projected.reverse();
        if(occludes)coverage.cover(projected,box,z1,sourceOrder);
      }
      if(portrait){
        let layers=portraitMasks.get(portrait);
        if(!layers)portraitMasks.set(portrait,layers=new Map());
        let item=layers.get(opacity);
        if(!item){
          const at=lens.camera({x:portrait.x/unit,y:portrait.y/unit,z:portrait.z/unit});
          if(at.z<=.035)return;
          const scale=lens.fy/(at.z*unit);
          item={where:lens.screen(at),z:at.z,rx:portrait.hw*scale,ry:portrait.hh*scale,radius:16*scale,
            character:portrait.character,image:portrait.image,color,sourceOrder,opacity,clips:[]};
          layers.set(opacity,item);queue.push(item);
        }
        item.clips.push(projected);
      }else queue.push({z:clipped.reduce((sum,p)=>sum+p.z,0)/clipped.length,points:projected,color,line,edge,sourceOrder,opacity});
    }
    if(selection){
      // Only normal pin surfaces accumulate opaque screen-cell coverage.
      // Faint neighborhoods and translucent meshes preserve farther contributions.
      const visible=selection.geometry.map(fragment=>{
        const vertices=fragment.points.map(p=>lens.camera({x:p.x/unit,y:p.y/unit,z:p.z/unit}));
        return {fragment,vertices,near:Math.min(...vertices.map(p=>p.z))};
      });
      visible.sort((a,b)=>a.near-b.near);
      const orders=new Map();
      for(const {fragment,vertices} of visible){
        if(!orders.has(fragment.mesh))orders.set(fragment.mesh,orders.size);
        sourceOrder=orders.get(fragment.mesh);
        const portrait=fragment.mesh?.portrait;
        if(portrait?.character && hidePortrait)continue;
        const {material,opacityScale}=fragment;
        primitive(vertices,fragment.color,vertices.length===2,false,0,opacityScale*material.opacity,
          opacityScale===1 && !material.transparent && material.opacity===1 && !material.alphaMap && !material.alphaTest,portrait);
      }
    }
    const physicalPlates=new Set();
    function plate(p){
      if(p.workshop)return;
      physicalPlates.add(p.id);
      const s=slab(p,unit);
      const center=lens.camera(s.center);
      if(!lens.visible(center,s.radius) || s.radius*lens.fy<.35*(center.z-s.radius))return;
      const color=p.nookTrack?.ink??terrainColor?.(p)??p.color??0x527d85;
      candidates.push({plate:s,color,center,radius:s.radius,near:center.z-s.radius,order:candidates.length});
    }
    if(!selection){
      for(const p of terrain??[])plate(p);
      for(const batch of terrainPreview??[])for(const p of batch.plates)plate(p);
    }
    const solids=selection?empty:readSolids?.()??snapshot.solids??empty;
    for(const solid of solids){
      if(solid.terrainSurface && physicalPlates.has(solid.plateId))continue;
      const center=lens.camera(solid),radius=Math.hypot(solid.w,solid.h,solid.d)*.5;
      if(!lens.visible(center,radius))continue;
      candidates.push({solid,center,radius,near:center.z-radius,order:candidates.length});
    }
    candidates.sort((a,b)=>a.near-b.near);
    for(const {solid,plate,color,center,radius,near,order} of candidates){
      sourceOrder=order;
      // A portrait may extend past its body's collision bounds.
      if(coverage.occupied && !solid?.round && !solid?.model?.isSprite && coverage.hidden(lens.bounds(center,radius),near)){
        skippedModels++;continue;
      }
      if(plate){
        const verts=plate.points.map(lens.camera);
        for(const ids of faces)primitive(ids.map(i=>verts[i]),color,false,true,plate.side);
        continue;
      }
      const span=lens.fy*Math.max(solid.w,solid.h,solid.d)/Math.max(.035,near);
      const root=solid.model??solid.cabinetRoot;
      if(root?.isSprite || solid.round){
        const m=root?.isSprite?root.matrixWorld.elements:null;
        const at=m?lens.camera({x:m[12]/unit,y:m[13]/unit,z:m[14]/unit}):center;
        if(at.z<=.035)continue;
        const where=lens.screen(at);
        const image=m?root.material.map?.image:solid.portrait?.detail;
        const scale=solid.portrait?.frameRatio??1;
        const rx=lens.fy*(m?Math.hypot(m[0],m[1],m[2])/unit:solid.w*scale)/(at.z*2);
        const ry=lens.fy*(m?Math.hypot(m[4],m[5],m[6])/unit:solid.h*scale)/(at.z*2);
        queue.push({z:at.z,where,rx,ry,image,color:solid.color,sourceOrder,opacity:solid.ghost ? .45 : (root?.material?.opacity??1)});
      }else if(root && snapshot.cabinetHologram){
        if(span<(cap<640?1.25:.65))continue;
        const model=snapshot.cabinetHologram(root,unit,meshLimit(span));
        for(const part of model.parts){
          const verts=part.vertices.map(lens.camera);
          const {indices,step}=part;
          for(let i=0;i<indices.length;i+=step){
            const points=[verts[indices[i]],verts[indices[i+1]]];
            if(step===3)points.push(verts[indices[i+2]]);
            const side=part.material.side===2?0:(part.material.side===1?1:-1)*(part.mirrored?-1:1);
            primitive(points,part.paint[i/step]??part.base,step===2,false,side);
          }
        }
      }else{
        const hw=solid.w/2,hh=solid.h/2,hd=solid.d/2;
        const verts=[hh,-hh].flatMap(dy=>[[-hw,-hd],[hw,-hd],[hw,hd],[-hw,hd]].map(([dx,dz])=>
          lens.camera({x:solid.x+dx,y:solid.y+dy,z:solid.z+dz})));
        for(const ids of faces)primitive(ids.map(i=>verts[i]),solid.color??0x55979c,false,true);
      }
    }
    // The character uses the same physical radius and authored portrait as the world.
    const actor=lens.camera(snapshot.primary);
    if(!selection && !hidePortrait && actor.z>.035){
      queue.push({z:actor.z,character:true,where:lens.screen(actor),radius:lens.fy*(16/unit)/actor.z,sourceOrder:candidates.length});
    }
    queue.sort((a,b)=>b.z-a.z || a.sourceOrder-b.sourceOrder);
    ctx.lineWidth=.7;ctx.lineJoin='round';
    let batch=null;
    function flush(){
      if(!batch)return;
      const color=swatch(batch.color);
      if(!batch.line){ctx.fillStyle=color;ctx.globalAlpha=.42*batch.opacity;ctx.fill();}
      if(batch.line || batch.edge){ctx.strokeStyle=color;ctx.globalAlpha=.78*batch.opacity;ctx.stroke();}
      batch=null;
    }
    for(const item of queue){
      if(item.clips){
        flush();ctx.save();ctx.beginPath();
        for(const polygon of item.clips){
          ctx.moveTo(polygon[0].x,polygon[0].y);
          for(let i=1;i<polygon.length;i++)ctx.lineTo(polygon[i].x,polygon[i].y);
          ctx.closePath();
        }
        ctx.clip();
      }
      if(item.character){
        flush();
        ctx.globalAlpha=.8*(item.opacity??1);
        globalThis.drawGravyAvatar?.(ctx,item.where.x,item.where.y,item.radius,basis,snapshot.primary,actorColor,item.radius<16,plainTint);
      }else if(item.where){
        flush();
        ctx.globalAlpha=.72*item.opacity;
        const {x,y}=item.where;
        if(item.image)ctx.drawImage(item.image,x-item.rx,y-item.ry,item.rx*2,item.ry*2);
        else{
          ctx.beginPath();ctx.ellipse(x,y,item.rx,item.ry,0,0,Math.PI*2);
          ctx.fillStyle=swatch(item.color);ctx.fill();
        }
      }else{
        // Adjacent same-ink faces share a native path. Equal winding keeps
        // overlapping panels visible and preserves order across different inks.
        if(!batch || batch.color!==item.color || batch.line!==item.line || batch.edge!==item.edge || batch.opacity!==item.opacity){
          flush();batch=item;ctx.beginPath();
        }
        ctx.moveTo(item.points[0].x,item.points[0].y);
        for(let i=1;i<item.points.length;i++)ctx.lineTo(item.points[i].x,item.points[i].y);
        if(!item.line)ctx.closePath();
      }
      if(item.clips)ctx.restore();
    }
    flush();ctx.globalAlpha=1;
    if(record)record.cost=performance.now()-started;
    return {visionOpacity:normal,skippedModels,skippedFaces,drawn:queue.length};
  }
  function hide(canvas){if(canvas)canvas.hidden=true;}
  return Object.freeze({draw,hide,cameraFor,makeLens,meshLimit,modes,layers,select,moved,sizes,setSize,get size(){return size;},
    cycle(){select(modes[(modes.indexOf(mode)+1)%modes.length]);},
    setVisibility(value){if(Number.isInteger(value) && layers[value])visibility=value;},
    cycleVisibility(){visibility=(visibility+1)%layers.length;},
    reset(){mode='cinematic';automatic=true;},
    get mode(){return mode;},get automatic(){return automatic;},get visibility(){return visibility;},get layer(){return layers[visibility];}});
})();
