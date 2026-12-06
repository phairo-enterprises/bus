// The second camera observes the live world without the avatar's visibility cuts.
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
  function cameraFor(snapshot,projection){
    const basis=snapshot.cameraBasis;
    if(!basis)return null;
    // Follow and first person share a close camera stop. Past the stop both
    // images use the same complete optical frame, including pitch and bank.
    if(projection || !basis.secondEye)return basis;
    return {...basis,eye:basis.secondEye};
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
    return {camera,screen,clip,visible,fy};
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
    const sample={center,radius,points,side:Math.sign(winding),color:p.nookTrack?.ink??p.color??0x527d85};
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
  function draw(canvas,snapshot,{viewport,projection=false,readSolids,terrain=empty,terrainPreview=empty,unitsPerMetre:unit=29,
      actorColor,plainTint=false,hidePortrait=false,normal=1,time}={}){
    if(!snapshot?.primary || !snapshot.cameraBasis || !viewport?.width || !viewport.height){hide(canvas);return;}
    const {width,height}=viewport;
    const density=Math.min(1,640/Math.max(width,height));
    const w=Math.max(1,Math.round(width*density)),h=Math.max(1,Math.round(height*density));
    if(canvas.width!==w)canvas.width=w;
    if(canvas.height!==h)canvas.height=h;
    const basis=cameraFor(snapshot,projection);
    if(Number.isFinite(time)){
      const a=snapshot.primary,p=basis.projection;
      const signature=[w,h,projection,actorColor,plainTint,hidePortrait,terrain,terrainPreview,terrain?.length,
        basis.eye.x,basis.eye.y,basis.eye.z,basis.right.x,basis.right.y,basis.right.z,basis.up.x,basis.up.y,basis.up.z,
        p.x,p.y,p.offsetX,p.offsetY,a.x,a.y,a.z,a.yaw,a.pitch,a.roll];
      const prev=previousFrames.get(canvas);
      if(!canvas.hidden && prev && time-prev.time<100 && signature.every((value,i)=>value===prev.signature[i]))
        return {visionOpacity:normal};
      previousFrames.set(canvas,{signature,time});
    }
    const ctx=canvas.getContext('2d');
    canvas.hidden=false;
    ctx.clearRect(0,0,w,h);
    const lens=makeLens(basis,w,h,unit);
    const queue=[];
    function primitive(points,color,line=false,edge=false,side=0){
      const clipped=lens.clip(points,line);
      if(clipped.length<(line?2:3))return;
      const projected=clipped.map(lens.screen);
      if(!line){
        let area=0;
        for(let i=0,j=projected.length-1;i<projected.length;j=i++)area+=projected[j].x*projected[i].y-projected[i].x*projected[j].y;
        if(Math.abs(area)<.6 || side && side*area<=0)return;
        if(area<0)projected.reverse();
      }
      queue.push({z:clipped.reduce((sum,p)=>sum+p.z,0)/clipped.length,points:projected,color,line,edge});
    }
    const physicalPlates=new Set();
    function plate(p){
      if(p.workshop)return;
      physicalPlates.add(p.id);
      const s=slab(p,unit);
      const center=lens.camera(s.center);
      if(!lens.visible(center,s.radius) || s.radius*lens.fy<.35*(center.z-s.radius))return;
      const verts=s.points.map(lens.camera);
      for(const ids of faces)primitive(ids.map(i=>verts[i]),s.color,false,true,s.side);
    }
    for(const p of terrain??[])plate(p);
    for(const batch of terrainPreview??[])for(const p of batch.plates)plate(p);
    const solids=readSolids?.()??snapshot.solids??[];
    for(const solid of solids){
      if(solid.terrainSurface && physicalPlates.has(solid.plateId))continue;
      const center=lens.camera(solid),radius=Math.hypot(solid.w,solid.h,solid.d)*.5;
      if(!lens.visible(center,radius))continue;
      const span=lens.fy*Math.max(solid.w,solid.h,solid.d)/Math.max(.035,center.z-radius);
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
        queue.push({z:at.z,where,rx,ry,image,color:solid.color,opacity:solid.ghost ? .45 : (root?.material?.opacity??1)});
      }else if(root && snapshot.cabinetHologram){
        if(span<.65)continue;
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
    if(!hidePortrait && actor.z>.035){
      queue.push({z:actor.z,character:true,where:lens.screen(actor),radius:lens.fy*(16/unit)/actor.z});
    }
    queue.sort((a,b)=>b.z-a.z);
    ctx.lineWidth=.7;ctx.lineJoin='round';
    let batch=null;
    function flush(){
      if(!batch)return;
      const color=swatch(batch.color);
      if(!batch.line){ctx.fillStyle=color;ctx.globalAlpha=.42;ctx.fill();}
      if(batch.line || batch.edge){ctx.strokeStyle=color;ctx.globalAlpha=.78;ctx.stroke();}
      batch=null;
    }
    for(const item of queue){
      if(item.character){
        flush();
        ctx.globalAlpha=.8;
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
        if(!batch || batch.color!==item.color || batch.line!==item.line || batch.edge!==item.edge){
          flush();batch=item;ctx.beginPath();
        }
        ctx.moveTo(item.points[0].x,item.points[0].y);
        for(let i=1;i<item.points.length;i++)ctx.lineTo(item.points[i].x,item.points[i].y);
        if(!item.line)ctx.closePath();
      }
    }
    flush();ctx.globalAlpha=1;
    return {visionOpacity:normal};
  }
  function hide(canvas){if(canvas)canvas.hidden=true;}
  return Object.freeze({draw,hide,cameraFor,makeLens,meshLimit,modes,layers,select,moved,
    cycle(){select(modes[(modes.indexOf(mode)+1)%modes.length]);},
    setVisibility(value){if(Number.isInteger(value) && layers[value])visibility=value;},
    cycleVisibility(){visibility=(visibility+1)%layers.length;},
    reset(){mode='cinematic';automatic=true;},
    get mode(){return mode;},get automatic(){return automatic;},get visibility(){return visibility;},get layer(){return layers[visibility];}});
})();
