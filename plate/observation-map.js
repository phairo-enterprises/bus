// Project nearby geometry from the avatar along the active camera's actual
// axes. The compact aperture is the rear half of that volume.
globalThis.ObservationMap = (() => {
  const tau=2*Math.PI;
  const storageKey='max.observation-map.size';
  const sizeLimits={small:[.46,355],medium:[.62,480],large:[.76,650]};
  const views=new WeakMap();
  const terrainMeshes=new WeakMap();
  let size='medium';
  function setSize(value) {
    if (!Object.hasOwn(sizeLimits,value)) return;
    size=value;
    try { localStorage.setItem(storageKey,value); } catch {}
  }
  try {const saved=localStorage.getItem(storageKey);if(Object.hasOwn(sizeLimits,saved))size=saved;} catch {}

  const finite=p=>p && [p.x,p.y,p.z].every(Number.isFinite);
  const dot=(p,q)=>p.x*q.x+p.y*q.y+p.z*q.z;
  function plateauShapes(terrain,unit) {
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
      return {plateId:p.id,x:(p.minX+p.maxX)/(2*unit),z:(p.minZ+p.maxZ)/(2*unit),y:(lo+hi)/2,
        w:(p.maxX-p.minX)/unit,d:(p.maxZ-p.minZ)/unit,h:hi-lo,ground:true,
        graded:Boolean(p.gradeX || p.gradeZ),corners:[...bottom,...top]};
    });
    terrainMeshes.set(terrain,shapes);
    return shapes;
  }
  function extent(s,origin) {
    return Math.hypot(Math.abs(s.x-origin.x)+s.w/2,Math.abs(s.y-origin.y)+s.h/2,Math.abs(s.z-origin.z)+s.d/2);
  }
  function hide(canvas) {
    if (canvas) {canvas.hidden=true;views.delete(canvas);}
  }

  // Clip in 3D before projection so a wall crossing the rear aperture keeps
  // exactly its rear portion even when all of its original vertices lie offscreen.
  function clipDepth(points,limit,upper=true) {
    const result=[];
    let a=points.at(-1);
    let aInside=a && (upper ? a.depth<=limit : a.depth>=limit);
    for (const b of points) {
      const bInside=upper ? b.depth<=limit : b.depth>=limit;
      if (aInside!==bInside) {
        const f=(limit-a.depth)/(b.depth-a.depth);
        result.push({right:a.right+(b.right-a.right)*f,up:a.up+(b.up-a.up)*f,depth:limit});
      }
      if (bInside) result.push(b);
      a=b;aInside=bInside;
    }
    return result;
  }

  function draw(canvas,snapshot,{main=false,anchor,viewport,available,zoom=1,scale=1,rangeScale=1,position,terrain,
      unitsPerMetre=29,time=performance.now(),reducedMotion=false}={}) {
    const primary=snapshot?.primary,basis=snapshot?.cameraBasis;
    const pullback=Math.max(0,Math.min(1,-Math.log2(zoom)/3));
    if (!canvas || !finite(primary) || !finite(basis?.right) || !finite(basis?.up) || !finite(basis?.forward) ||
        !viewport?.width || !viewport?.height || (!main && !anchor && pullback<1)) {hide(canvas);return;}
    const ctx=canvas.getContext('2d');
    if (!ctx) {hide(canvas);return;}
    const w=viewport.width,h=viewport.height;
    let view=views.get(canvas);
    if (!view) {view={progress:main?1:0,target:main,start:time,from:main?1:0,last:-Infinity};views.set(canvas,view);}
    if (view.target!==main) {
      view.target=main;view.from=view.progress;view.start=time;
    }
    const t=reducedMotion?1:Math.min(1,Math.max(0,(time-view.start)/260));
    view.progress=view.from+(Number(main)-view.from)*t*t*(3-2*t);
    const p=Math.max(view.progress,pullback);
    const [fraction,maximum]=sizeLimits[size];
    const startX=position?.x ?? anchor?.x ?? w/2,startY=position?.y ?? anchor?.y ?? h/2;
    const box=available?.left<=startX && startX<=available?.right && available?.top<=startY && startY<=available?.bottom ?
      available : {left:0,top:0,right:w,bottom:h};
    const aw=box.right-box.left,ah=box.bottom-box.top,margin=Math.min(8,aw*.02,ah*.02);
    // Allow the recovered 57-texel body to remain legible at ordinary zoom,
    // including first person, whose camera lies within the physical sphere.
    const bodyRadius=Math.max(anchor?.radius || 0,28.5*Math.min(1,zoom));
    const desired=Math.max(Math.min(180,w*.55),Math.min(w*fraction,h*.62,maximum),bodyRadius*8);
    const clamp=(v,low,high)=>Math.max(low,Math.min(high,v));
    const fitAt=(x,y)=>Math.max(1,2*(Math.min(x-box.left,box.right-x,y-box.top,box.bottom-y)-margin));
    const compact=Math.min(desired,aw*.97,ah*.94,fitAt(startX,startY)*.96);
    const middleX=(box.left+box.right)/2;
    const lower=clamp(Math.max(box.top+ah*.60,startY+Math.min(28,(box.bottom-startY)*.08)),
      box.top+compact/2+margin,box.bottom-compact/2-margin);
    const endX=position?startX:middleX,endY=position?startY:lower;
    const expanded=Math.max(compact,Math.min(aw*.95,ah*.90,fitAt(endX,endY)));
    const x=startX+(endX-startX)*p,y=startY+(endY-startY)*p;
    const requested=Math.max(1,(compact+(expanded-compact)*p)*scale);
    const diameter=Math.max(1,Math.floor(Math.min(requested,fitAt(x,y))));
    canvas.hidden=false;
    if (canvas.dataset.size!==size) canvas.dataset.size=size;
    if (view.diameter!==diameter) {
      canvas.style.width=diameter+'px';canvas.style.height=diameter+'px';view.diameter=diameter;
    }
    const location='translate('+x.toFixed(2)+'px,'+y.toFixed(2)+'px) translate(-50%,-50%)';
    if(view.location!==location) {canvas.style.transform=location;view.location=location;}
    const dpr=Math.min(2,canvas.ownerDocument.defaultView.devicePixelRatio||1);
    const pixels=Math.max(1,Math.round(diameter*dpr));
    const {right,up,forward}=basis,secondary=snapshot.secondary;
    const rangeSolids=snapshot.solids || [],shapes=plateauShapes(terrain,unitsPerMetre);
    let fit=13;
    if (p>0) {
      for(const s of shapes) fit=Math.max(fit,extent(s,primary));
      for(const s of rangeSolids) if(finite(s) && Number.isFinite(s.w+s.h+s.d)) fit=Math.max(fit,extent(s,primary));
    }
    const automaticRange=13*(fit*1.05/13)**p;
    const range=automaticRange/(rangeScale*Math.max(1,requested/diameter));
    const aperture=Math.max(.25,diameter/2-2);
    const ballRadius=Math.min(aperture*.78,bodyRadius*scale*(1-(1-13/(fit*1.05))*view.progress));
    view.placement={x,y,radius:aperture,ballRadius,progress:p,range};
    const state=[primary.x,primary.y,primary.z,primary.yaw,right.x,right.y,right.z,up.x,up.y,up.z,
      forward.x,forward.y,forward.z,secondary?.x,secondary?.y,secondary?.z,secondary?.yaw,p,zoom,pixels,basis.fov,ballRadius,range];
    if (time-view.last<80 && view.state && state.every((v,i)=>v===view.state[i])) return;
    view.last=time;view.state=state;
    if (canvas.width!==pixels || canvas.height!==pixels) {canvas.width=pixels;canvas.height=pixels;}
    ctx.setTransform(pixels/diameter,0,0,pixels/diameter,0,0);
    ctx.clearRect(0,0,diameter,diameter);
    const mid=diameter/2,radius=aperture;
    const angle=Math.max(25,Math.min(90,basis.fov || 48))*Math.PI/180;
    const lens=range/Math.sin(angle/2);
    const focal=radius/Math.tan(angle/2);
    const frontLimit=range*p;
    function local(x,y,z) {
      const delta={x:x-primary.x,y:y-primary.y,z:z-primary.z};
      return {right:dot(delta,right),up:dot(delta,up),depth:dot(delta,forward)};
    }
    function screen(v) {
      const scale=focal/(lens+v.depth);
      return [mid+scale*v.right,mid-scale*v.up];
    }
    ctx.save();
    ctx.beginPath();ctx.arc(mid,mid,radius,0,tau);ctx.clip();
    const surfaces=[];
    const faces=[[0,3,2,1],[4,5,6,7],[0,1,5,4],[1,2,6,5],[2,3,7,6],[3,0,4,7]];
    const renderTiles=new Set(rangeSolids.map(s=>s.plateId).filter(Boolean));
    const resolved=shapes.filter(s=>s.graded || !renderTiles.has(s.plateId));
    const replaced=new Set(resolved.map(s=>s.plateId));
    for (const s of [...rangeSolids.filter(s=>!replaced.has(s.plateId)),...resolved]) {
      if (!finite(s) || ![s.w,s.h,s.d].every(Number.isFinite)) continue;
      const rx=s.x-primary.x,ry=s.y-primary.y,rz=s.z-primary.z;
      const depth=rx*forward.x+ry*forward.y+rz*forward.z;
      const extent=(Math.abs(forward.x)*s.w+Math.abs(forward.y)*s.h+Math.abs(forward.z)*s.d)/2;
      if(depth-extent>frontLimit || depth+extent < -range) continue;
      const dx=Math.max(0,Math.abs(rx)-s.w/2);
      const dy=Math.max(0,Math.abs(ry)-s.h/2);
      const dz=Math.max(0,Math.abs(rz)-s.d/2);
      if (dx*dx+dy*dy+dz*dz>range*range) continue;
      const vx=[Math.max(primary.x-range,s.x-s.w/2),Math.min(primary.x+range,s.x+s.w/2)];
      const vy=[Math.max(primary.y-range,s.y-s.h/2),Math.min(primary.y+range,s.y+s.h/2)];
      const vz=[Math.max(primary.z-range,s.z-s.d/2),Math.min(primary.z+range,s.z+s.d/2)];
      const corners=s.corners?s.corners.map(v=>local(v.x,v.y,v.z)):[];
      if (!s.corners) for (const y of vy) for (const [ix,iz] of [[0,0],[1,0],[1,1],[0,1]]) corners.push(local(vx[ix],y,vz[iz]));
      for (const face of faces) {
        let clipped=face.map(i=>corners[i]);
        if(depth+extent>frontLimit) clipped=clipDepth(clipped,frontLimit);
        if(depth-extent < -range) clipped=clipDepth(clipped,-range,false);
        if (clipped.length<3) continue;
        const points=clipped.map(screen);
        let area=0;
        for(let i=0;i<points.length;i++) {
          const a=points[i],b=points[(i+1)%points.length];area+=a[0]*b[1]-a[1]*b[0];
        }
        if (area<=.01) continue;
        surfaces.push({points,depth:clipped.reduce((sum,v)=>sum+v.depth,0)/clipped.length,solid:s});
      }
    }
    surfaces.sort((a,b)=>b.depth-a.depth);
    ctx.lineWidth=.8;
    for(const {points,solid} of surfaces) {
      ctx.beginPath();ctx.moveTo(...points[0]);for(let i=1;i<points.length;i++)ctx.lineTo(...points[i]);ctx.closePath();
      ctx.fillStyle=solid.selected?'rgba(222,165,76,.35)':solid.cabinet?'rgba(70,155,171,.36)':
        solid.ground?'rgba(41,74,86,.20)':'rgba(71,108,127,.31)';
      ctx.fill();
      ctx.strokeStyle='rgba(9,29,38,.38)';ctx.lineWidth=1.8;ctx.stroke();
      ctx.strokeStyle=solid.selected?'rgba(255,213,138,.85)':solid.ground?'rgba(145,202,205,.43)':'rgba(185,231,231,.67)';
      ctx.lineWidth=.8;ctx.stroke();
    }
    // The intersection of the spherical volume and its depth cutoff is a
    // circle facing the lens. Its far edge closes as the whole sphere opens.
    if(p<1) {
      const rim=focal*Math.sqrt(Math.max(0,range*range-frontLimit*frontLimit))/(lens+frontLimit);
      ctx.beginPath();ctx.arc(mid,mid,rim,0,tau);
      ctx.strokeStyle='rgba(9,29,38,.50)';ctx.lineWidth=2.4;ctx.stroke();
      ctx.strokeStyle='rgba(171,226,227,.54)';ctx.lineWidth=1;ctx.stroke();
    }
    // The horizontal range ring can be seen edge-on. Two world-vertical
    // meridians preserve the shape of the rear hemisphere at that angle.
    ctx.lineWidth=.8;
    for (const [a,b,metres] of [['x','z',range/2],['x','z',range],['x','y',range],['y','z',range]]) {
      ctx.beginPath();
      let last=null;
      for(let i=0;i<=64;i++) {
        const angle=tau*i/64;
        const delta={x:0,y:0,z:0};delta[a]=metres*Math.sin(angle);delta[b]=metres*Math.cos(angle);
        const v={right:dot(delta,right),up:dot(delta,up),depth:dot(delta,forward)};
        if(last && (last.depth<=frontLimit || v.depth<=frontLimit)) {
          const ends=clipDepth([last,v],frontLimit);
          if(ends.length>1) {
            const start=last.depth<=frontLimit?last:ends[0],finish=v.depth<=frontLimit?v:ends.at(-1);
            ctx.moveTo(...screen(start));ctx.lineTo(...screen(finish));
          }
        }
        last=v;
      }
      ctx.strokeStyle='rgba(9,29,38,.50)';ctx.lineWidth=2.4;ctx.stroke();
      ctx.strokeStyle=(a==='y'||b==='y')?'rgba(171,226,227,.54)':'rgba(189,231,227,.62)';
      ctx.lineWidth=1;ctx.stroke();
    }
    if(finite(secondary)) {
      const v=local(secondary.x,secondary.y,secondary.z);
      if (v.depth<=frontLimit && Math.hypot(v.right,v.up,v.depth)<=range) {
        const [x,y]=screen(v);ctx.fillStyle='#ffd287';ctx.beginPath();ctx.arc(x,y,3.5,0,tau);ctx.fill();
      }
    }
    ctx.restore();
    if (ballRadius>=.5) globalThis.drawGravyAvatar(ctx,mid,mid,ballRadius,basis,primary);
  }
  function placement(canvas) {return !canvas?.hidden && views.get(canvas)?.placement || null;}
  return Object.freeze({draw,hide,setSize,placement,get size(){return size;}});
})();
