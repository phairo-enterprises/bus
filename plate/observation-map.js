// Project nearby geometry from the avatar along the active camera's actual
// axes. The compact aperture is the rear half of that volume.
globalThis.ObservationMap = (() => {
  const tau=2*Math.PI;
  const storageKey='max.observation-map.size';
  const sizeLimits={small:[.21,166],medium:[.29,238],large:[.38,310]};
  const views=new WeakMap();
  let size='medium';
  function setSize(value) {
    if (!Object.hasOwn(sizeLimits,value)) return;
    size=value;
    try { localStorage.setItem(storageKey,value); } catch {}
  }
  try {const saved=localStorage.getItem(storageKey);if(Object.hasOwn(sizeLimits,saved))size=saved;} catch {}

  const finite=p=>p && [p.x,p.y,p.z].every(Number.isFinite);
  const dot=(p,q)=>p.x*q.x+p.y*q.y+p.z*q.z;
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

  function draw(canvas,snapshot,{main=false,anchor,viewport,zoom=1,time=performance.now(),reducedMotion=false}={}) {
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
    const compact=Math.max(96,Math.min(w*fraction,h*.43,maximum));
    const startX=anchor?.x ?? w/2,startY=anchor?.y ?? h/2;
    const margin=Math.min(8,w*.02,h*.02);
    const minimumExpanded=Math.min(w*.94,h*.77,compact*1.35);
    const lower=Math.min(h-margin-minimumExpanded/2,Math.max(minimumExpanded/2+margin,
      h*.60,startY+Math.min(32,(h-startY)*.10)));
    const expanded=Math.min(w*.94,h*.77,2*Math.min(lower-margin,h-lower-margin));
    const diameter=Math.max(1,Math.round(compact+(expanded-compact)*p));
    const x=startX+(w/2-startX)*p;
    const y=startY+(lower-startY)*p;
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
    const state=[primary.x,primary.y,primary.z,primary.yaw,right.x,right.y,right.z,up.x,up.y,up.z,
      forward.x,forward.y,forward.z,secondary?.x,secondary?.y,secondary?.z,secondary?.yaw,p,zoom,pixels,basis.fov];
    if (time-view.last<80 && view.state && state.every((v,i)=>v===view.state[i])) return;
    view.last=time;view.state=state;
    if (canvas.width!==pixels || canvas.height!==pixels) {canvas.width=pixels;canvas.height=pixels;}
    ctx.setTransform(pixels/diameter,0,0,pixels/diameter,0,0);
    ctx.clearRect(0,0,diameter,diameter);
    const mid=diameter/2,radius=mid-2;
    const range=Math.max(13+(65-13)*p,13/zoom);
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
    // Where rearward ground projects on screen depends on camera pitch.
    // At the horizon keep the lower half open for the ground beneath the eye.
    const horizontal=Math.hypot(forward.x,forward.z);
    if (p<1 && horizontal>.01) {
      const backward={x:-forward.x/horizontal,y:0,z:-forward.z/horizontal};
      let nx=dot(backward,right),ny=-dot(backward,up);
      const length=Math.hypot(nx,ny);
      if(length>.001){nx/=length;ny/=length;}else{nx=0;ny=up.y<0?-1:1;}
      const bx=mid-nx*radius*p,by=mid-ny*radius*p;
      ctx.beginPath();ctx.moveTo(bx-ny*diameter,by+nx*diameter);
      ctx.lineTo(bx+ny*diameter,by-nx*diameter);
      ctx.lineTo(bx+(ny+nx)*diameter,by+(ny-nx)*diameter);
      ctx.lineTo(bx+(nx-ny)*diameter,by+(ny+nx)*diameter);
      ctx.closePath();ctx.clip();
    }
    const surfaces=[];
    const faces=[[0,3,2,1],[4,5,6,7],[0,1,5,4],[1,2,6,5],[2,3,7,6],[3,0,4,7]];
    for (const s of snapshot.solids || []) {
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
      const corners=[];
      for (const y of vy) for (const [ix,iz] of [[0,0],[1,0],[1,1],[0,1]]) corners.push(local(vx[ix],y,vz[iz]));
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
      ctx.strokeStyle=solid.selected?'rgba(255,213,138,.85)':solid.ground?'rgba(128,187,193,.24)':'rgba(167,219,223,.59)';
      ctx.fill();ctx.stroke();
    }
    // Concentric range marks stay on the world's horizontal plane as the
    // lens pitches through horizontal and vertical orientations.
    ctx.lineWidth=.8;ctx.strokeStyle='rgba(174,220,219,.34)';
    for (const metres of [range/2,range]) {
      ctx.beginPath();
      let last=null;
      for(let i=0;i<=64;i++) {
        const a=tau*i/64, v=local(primary.x+metres*Math.sin(a),primary.y-.5,primary.z+metres*Math.cos(a));
        if(last && (last.depth<=frontLimit || v.depth<=frontLimit)) {
          const ends=clipDepth([last,v],frontLimit);
          if(ends.length>1) {
            const start=last.depth<=frontLimit?last:ends[0],finish=v.depth<=frontLimit?v:ends.at(-1);
            ctx.moveTo(...screen(start));ctx.lineTo(...screen(finish));
          }
        }
        last=v;
      }
      ctx.stroke();
    }
    if(finite(secondary)) {
      const v=local(secondary.x,secondary.y,secondary.z);
      if (v.depth<=frontLimit && Math.hypot(v.right,v.up,v.depth)<=range) {
        const [x,y]=screen(v);ctx.fillStyle='#ffd287';ctx.beginPath();ctx.arc(x,y,3.5,0,tau);ctx.fill();
      }
    }
    ctx.restore();
    const r=(6.5-2.5*p)*Math.min(1,Math.sqrt(zoom*8));
    if (r<.5) return;
    ctx.fillStyle='rgba(156,244,218,.93)';ctx.strokeStyle='rgba(14,41,49,.85)';ctx.lineWidth=1.4;
    ctx.beginPath();ctx.arc(mid,mid,r,0,tau);ctx.fill();ctx.stroke();
    const yaw=primary.yaw ?? 0, nose=local(primary.x+Math.sin(yaw),primary.y,primary.z+Math.cos(yaw));
    const n=Math.hypot(nose.right,nose.up);
    if (n>.12) {
      ctx.strokeStyle='rgba(176,255,232,.93)';ctx.lineWidth=1.7;
      ctx.beginPath();ctx.moveTo(mid,mid);ctx.lineTo(mid+nose.right/n*(r+4),mid-nose.up/n*(r+4));ctx.stroke();
    }
  }
  return Object.freeze({draw,hide,setSize,get size(){return size;}});
})();
