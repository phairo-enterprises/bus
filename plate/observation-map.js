// Local horizontal projection. The calling dispatcher supplies observations in
// metres and headings clockwise from +z. The display keeps no discovery state.
globalThis.ObservationMap = (() => {
  const colours = {near:'#94e8d1',donut:'#87a9c3',orb:'#aba2c9',memory:'#858699'};
  const finitePose = p => p && Number.isFinite(p.x) && Number.isFinite(p.z);
  const storageKey = 'max.observation-map.size';
  let size = 'medium';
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
    if (canvas && !canvas.hidden) canvas.hidden = true;
  }
  function draw(canvas, snapshot) {
    if (!canvas || !finitePose(snapshot?.primary)) { hide(canvas); return; }
    const ctx = canvas.getContext('2d');
    if (!ctx) { hide(canvas); return; }
    if (canvas.dataset.size!==size) canvas.dataset.size=size;
    if (canvas.hidden) canvas.hidden=false;
    // Keep symbols and world coverage in logical units at every display size.
    const w=150, h=84, cx=w/2, cy=h/2;
    const density=canvas.ownerDocument.defaultView.devicePixelRatio||1;
    const width=Math.max(1,Math.round(canvas.clientWidth*density));
    const height=Math.max(1,Math.round(canvas.clientHeight*density));
    if (canvas.width!==width) canvas.width=width;
    if (canvas.height!==height) canvas.height=height;
    ctx.setTransform(width/w,0,0,height/h,0,0);
    const {primary,secondary,marks} = snapshot;
    const range = Number.isFinite(snapshot.range) && snapshot.range > 0 ? snapshot.range : 24;
    const scale = (cy - 7) / range;
    // The plate supplies the camera's horizontal bearing. Keep the established
    // north-up projection for clients that do not supply a camera.
    const followsCamera = Number.isFinite(snapshot.bearing);
    const sin = followsCamera ? Math.sin(snapshot.bearing) : 0;
    const cos = followsCamera ? Math.cos(snapshot.bearing) : 1;
    const offset = p => {
      const dx=(p.x-primary.x)*scale, dz=(p.z-primary.z)*scale;
      return followsCamera ? [sin*dz-cos*dx, -sin*dx-cos*dz] : [dx,-dz];
    };
    ctx.clearRect(0,0,w,h);
    ctx.lineWidth=1;
    ctx.strokeStyle='#6c8c8b65';
    ctx.beginPath();ctx.arc(cx,cy,(cy-7)/2,0,2*Math.PI);ctx.stroke();
    ctx.beginPath();ctx.arc(cx,cy,cy-7,0,2*Math.PI);ctx.stroke();
    const cabinets=[];
    for (const mark of marks || []) {
      if (!finitePose(mark) || !Object.hasOwn(colours,mark.field)) continue;
      const [dx,dy]=offset(mark), x=cx+dx, y=cy+dy;
      if (x<2 || x>w-2 || y<2 || y>h-2) continue;
      if (mark.cabinet) { cabinets.push({x,y,selected:mark.selected}); continue; }
      ctx.fillStyle=colours[mark.field];
      ctx.globalAlpha=mark.field==='memory'
        ? Math.max(.18,.55/(1+Math.max(0,Number(mark.ageMs)||0)/2000)) : 1;
      const size=mark.field==='near'?3:2;
      ctx.fillRect(Math.round(x-size/2),Math.round(y-size/2),size,size);
    }
    ctx.globalAlpha=1;
    for (const {x,y,selected} of cabinets) {
      ctx.fillStyle=selected?'#ffe194':'#bde3df';
      ctx.strokeStyle='#122034';
      ctx.lineWidth=1;
      const size=selected?4.5:3;
      ctx.beginPath();ctx.moveTo(x,y-size);ctx.lineTo(x+size,y);
      ctx.lineTo(x,y+size);ctx.lineTo(x-size,y);ctx.closePath();ctx.fill();ctx.stroke();
    }
    // A parked body retains its bearing if the player moves beyond this inset.
    if (finitePose(secondary)) {
      const [dx,dy]=offset(secondary);
      const shrink=Math.max(1,Math.abs(dx)/(cx-8),Math.abs(dy)/(cy-8));
      const x=cx+dx/shrink, y=cy+dy/shrink;
      ctx.lineWidth=2;ctx.strokeStyle='#ffce79';
      ctx.beginPath();ctx.moveTo(x,y-6.5);ctx.lineTo(x+6.5,y);
      ctx.lineTo(x,y+6.5);ctx.lineTo(x-6.5,y);ctx.closePath();ctx.stroke();
      if (shrink>1) {
        const angle=Math.atan2(dy,dx);
        ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+6*Math.cos(angle),y+6*Math.sin(angle));ctx.stroke();
      }
    }
    const heading=Number.isFinite(primary.yaw)?primary.yaw:0;
    ctx.save();ctx.translate(cx,cy);ctx.rotate(followsCamera?snapshot.bearing-heading:heading);
    ctx.fillStyle='#d1fff1';ctx.strokeStyle='#123c3d';ctx.lineWidth=1.5;
    ctx.beginPath();ctx.moveTo(0,-5);ctx.lineTo(3.8,3.8);ctx.lineTo(0,2.3);
    ctx.lineTo(-3.8,3.8);ctx.closePath();ctx.fill();ctx.stroke();ctx.restore();
  }
  return Object.freeze({draw,hide,setSize,get size(){return size;}});
})();
