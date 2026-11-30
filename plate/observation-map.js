// Local horizontal projection. The calling dispatcher supplies observations in
// metres and headings clockwise from +z. The display keeps no discovery state.
globalThis.ObservationMap = (() => {
  const colours = {near:'#94e8d1',donut:'#87a9c3',orb:'#aba2c9',memory:'#858699'};
  const finitePose = p => p && Number.isFinite(p.x) && Number.isFinite(p.z);
  function hide(canvas) {
    if (canvas && !canvas.hidden) canvas.hidden = true;
  }
  function draw(canvas, snapshot) {
    if (!canvas || !finitePose(snapshot?.primary)) { hide(canvas); return; }
    const ctx = canvas.getContext('2d');
    if (!ctx) { hide(canvas); return; }
    const {primary,secondary,marks} = snapshot;
    const w = canvas.width, h = canvas.height, cx = w / 2, cy = h / 2;
    const range = Number.isFinite(snapshot.range) && snapshot.range > 0 ? snapshot.range : 24;
    const scale = (cy - 7) / range;
    ctx.clearRect(0,0,w,h);
    ctx.lineWidth=1;
    ctx.strokeStyle='#6c8c8b65';
    ctx.beginPath();ctx.arc(cx,cy,(cy-7)/2,0,2*Math.PI);ctx.stroke();
    ctx.beginPath();ctx.arc(cx,cy,cy-7,0,2*Math.PI);ctx.stroke();
    for (const mark of marks || []) {
      if (!finitePose(mark) || !Object.hasOwn(colours,mark.field)) continue;
      const x=cx+(mark.x-primary.x)*scale, y=cy-(mark.z-primary.z)*scale;
      if (x<2 || x>w-2 || y<2 || y>h-2) continue;
      ctx.fillStyle=colours[mark.field];
      ctx.globalAlpha=mark.field==='memory'
        ? Math.max(.18,.55/(1+Math.max(0,Number(mark.ageMs)||0)/2000)) : 1;
      const size=mark.field==='near'?3:2;
      ctx.fillRect(Math.round(x-size/2),Math.round(y-size/2),size,size);
    }
    ctx.globalAlpha=1;
    // A parked body retains its bearing if the player moves beyond this inset.
    if (finitePose(secondary)) {
      const dx=(secondary.x-primary.x)*scale, dy=-(secondary.z-primary.z)*scale;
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
    ctx.save();ctx.translate(cx,cy);ctx.rotate(Number.isFinite(primary.yaw)?primary.yaw:0);
    ctx.fillStyle='#d1fff1';ctx.strokeStyle='#123c3d';ctx.lineWidth=1.5;
    ctx.beginPath();ctx.moveTo(0,-5);ctx.lineTo(3.8,3.8);ctx.lineTo(0,2.3);
    ctx.lineTo(-3.8,3.8);ctx.closePath();ctx.fill();ctx.stroke();ctx.restore();
    if (canvas.hidden) canvas.hidden=false;
  }
  return Object.freeze({draw,hide});
})();
