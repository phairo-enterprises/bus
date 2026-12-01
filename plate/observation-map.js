// Positions and box dimensions are in metres. Project primitive scene geometry
// with the game camera's bearing and an independent, fixed downward pitch.
globalThis.ObservationMap = (() => {
  const finitePose = p => p && [p.x,p.y,p.z].every(Number.isFinite);
  const storageKey='max.observation-map.size';
  let size='medium';
  function setSize(value) {
    if (!['small','medium','large'].includes(value)) return;
    size=value;
    try { localStorage.setItem(storageKey,value); } catch {}
  }
  try {
    const saved=localStorage.getItem(storageKey);
    if (saved==='small' || saved==='large') size=saved;
  } catch {}

  function hide(canvas) {
    if (canvas) canvas.hidden=true;
  }

  function draw(canvas,snapshot,{main=false}={}) {
    if (!canvas || !finitePose(snapshot?.primary)) {hide(canvas);return;}
    const ctx=canvas.getContext('2d');
    if (!ctx) {hide(canvas);return;}
    if (canvas.dataset.size!==size) canvas.dataset.size=size;
    canvas.hidden=false;
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if (!w || !h) return;
    const density=Math.min(2,canvas.ownerDocument.defaultView.devicePixelRatio||1);
    const width=Math.round(w*density),height=Math.round(h*density);
    if (canvas.width!==width) canvas.width=width;
    if (canvas.height!==height) canvas.height=height;
    ctx.setTransform(width/w,0,0,height/h,0,0);
    ctx.clearRect(0,0,w,h);
    const {primary,secondary,bearing,solids=[]}=snapshot;
    const yaw=Number.isFinite(bearing)?bearing:primary.yaw||0;
    const sin=Math.sin(yaw),cos=Math.cos(yaw);
    const pitch=.68,sp=Math.sin(pitch),cp=Math.cos(pitch);
    const cx=w/2,cy=h*.53;
    const range=main?65:13;
    const scale=Math.min(w*.47,h*.44/sp)/range;
    function project(x,y,z) {
      const dx=x-primary.x,dy=y-primary.y,dz=z-primary.z;
      const depth=sin*dx+cos*dz;
      return [cx+scale*(sin*dz-cos*dx),cy-scale*(depth*sp+dy*cp),depth*cp-dy*sp];
    }
    function polygon(points,fill,edge) {
      ctx.beginPath(); ctx.moveTo(points[0][0],points[0][1]);
      for (const point of points.slice(1)) ctx.lineTo(point[0],point[1]);
      ctx.closePath(); ctx.fillStyle=fill; ctx.fill();
      if (edge) {ctx.strokeStyle=edge;ctx.stroke();}
    }

    const blocks=[];
    for (const solid of solids) {
      if (!finitePose(solid)) continue;
      if (Math.hypot(solid.x-primary.x,solid.z-primary.z)>range*1.75+Math.hypot(solid.w,solid.d)/2) continue;
      const {x,y,z,w:boxW,h:boxH,d:boxD}=solid;
      const corners=[
        [x-boxW/2,z-boxD/2],[x+boxW/2,z-boxD/2],
        [x+boxW/2,z+boxD/2],[x-boxW/2,z+boxD/2]
      ];
      const top=corners.map(([x,z])=>project(x,y+boxH/2,z));
      if (solid.ground) {
        polygon(top,'#203841','#324b54');
        continue;
      }
      const bottom=corners.map(([x,z])=>project(x,y-boxH/2,z));
      if (Math.max(...top.map(p=>p[0]),...bottom.map(p=>p[0]))<0 ||
          Math.min(...top.map(p=>p[0]),...bottom.map(p=>p[0]))>w) continue;
      blocks.push({solid,top,bottom,depth:project(x,y,z)[2]});
    }
    ctx.lineWidth=1;
    for (const distance of [range/2,range]) {
      const floor=project(primary.x,primary.y-1,primary.z);
      ctx.beginPath();ctx.ellipse(floor[0],floor[1],distance*scale,distance*scale*sp,0,0,Math.PI*2);
      ctx.strokeStyle='#66879070';ctx.stroke();
    }
    blocks.sort((a,b)=>b.depth-a.depth);
    for (const {solid,top,bottom} of blocks) {
      const sides=top.map((p,i)=>[p,top[(i+1)%4],bottom[(i+1)%4],bottom[i]]);
      const sideDepth=face=>face[0][2]+face[1][2];
      sides.sort((a,b)=>sideDepth(b)-sideDepth(a));
      const edge=solid.selected?'#f3ca7e':'#719caa';
      for (const side of sides.slice(2)) polygon(side,solid.cabinet?'#305565':'#2e4656',edge);
      polygon(top,solid.selected?'#d7aa62':solid.cabinet?'#80bbc5':'#536e7b',edge);
    }

    function avatar(pose,colour) {
      if (!finitePose(pose)) return;
      const heading=pose.yaw||0;
      const [x,y]=project(pose.x,pose.y,pose.z);
      const r=main?8:5;
      const [dx,dy]=project(pose.x+Math.sin(heading),pose.y,pose.z+Math.cos(heading));
      const angle=Math.atan2(dy-y,dx-x);
      ctx.fillStyle=colour;ctx.strokeStyle='#10262f';ctx.lineWidth=1.5;
      ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();ctx.stroke();
      ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+Math.cos(angle)*(r+7),y+Math.sin(angle)*(r+7));
      ctx.strokeStyle=colour;ctx.stroke();
    }
    avatar(secondary,'#ffd287');
    avatar(primary,'#a2f5dd');
  }

  return Object.freeze({draw,hide,setSize,get size(){return size;}});
})();
