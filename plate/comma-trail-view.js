// Session coordinates are local millimetres: forward, right, up. Convert to
// the engine's right-handed presentation frame (right, up, backward) only for drawing.
export function createTrailPlayback() {
  let samples = [], trip, segment, live = false, preview = null;
  let playing = false, time = 0, previousFrame = null, firstTime = 0, updatedAt = 0;
  let more = false;
  function seek(value) {
    if (!samples.length) return;
    time = Math.max(samples[0].tMs, Math.min(samples.at(-1).tMs, value));
    if (time >= samples.at(-1).tMs) playing = false;
    previousFrame = null;
  }
  function receive(data, now = performance.now()) {
    updatedAt = now;
    const continuation = data?.append && trip === data.trip && segment === data.segment;
    if (!continuation) {
      samples = [];
      previousFrame = null;
      playing = false;
    }
    more = Boolean(data?.more);
    live = Boolean(data?.live);
    preview = data?.preview ?? null;
    trip = data?.trip;
    segment = data?.segment;
    const incoming = data?.samples ?? [];
    if (!continuation && incoming.length) firstTime = incoming[0].tMs;
    for (const p of live && incoming.length > 2048 ? incoming.slice(-2048) : incoming) {
      if (p.tMs > (samples.at(-1)?.tMs ?? -Infinity)) samples.push(p);
    }
    if (live) {
      if (samples.length > 2048) samples.splice(0, samples.length - 2048);
      playing = false;
      time = samples.at(-1)?.tMs ?? 0;
    } else if (!continuation) {
      time = samples[0]?.tMs ?? 0;
      playing = samples.length > 1;
    }
  }
  function frame(now) {
    if (!samples.length) return null;
    if (playing && previousFrame !== null) time += Math.max(0, now - previousFrame);
    previousFrame = now;
    const start = firstTime, end = samples.at(-1).tMs;
    const nextPart = more && playing && time >= end;
    if (time >= end) { time = end; playing = false; more = false; }
    let lo = 0, hi = samples.length;
    while (lo + 1 < hi) {
      const mid = Math.floor((lo + hi) / 2);
      if (samples[mid].tMs <= time) lo = mid;
      else hi = mid;
    }
    const a = samples[lo], b = samples[lo + 1] ?? a;
    const t = b === a ? 0 : (time - a.tMs) / (b.tMs - a.tMs);
    const lerp = k => a[k] + t * (b[k] - a[k]);
    const delta = (b.yawMrad - a.yawMrad) / 1000;
    const yaw = a.yawMrad / 1000 + t * Math.atan2(Math.sin(delta), Math.cos(delta));
    const stale = live && now - updatedAt > 2500;
    let plan=null, planOrigin=a;
    if(!stale) {
      if(live && preview) plan=preview;
      else {
        // Stored predictions belong to the vehicle pose that produced them.
        // Suppress stale geometry even when the selected segment is stationary.
        for(let i=lo;i>=0 && time-samples[i].tMs<=1000;i--) {
          if(samples[i].telemetry?.preview){
            plan=samples[i].telemetry.preview;planOrigin=samples[i];break;
          }
        }
      }
    }
    return {start, end, time, live, stale, playing, nextPart, samples, index:lo,
      telemetry:a.telemetry, preview:plan, planOrigin,
      car:{xMm:lerp('xMm'), yMm:lerp('yMm'), zMm:lerp('zMm'), yaw}};
  }
  return {receive, frame, seek, suspend(){ previousFrame = null; },
    toggle() {
      if (live || samples.length < 2) return;
      if (time >= samples.at(-1).tMs) seek(samples[0].tMs);
      playing = !playing;
      previousFrame = null;
    }};
}

const ink = {trail:0x58ebd3, plan:0xffb950, lane:0x9caec5, car:0xeaf5ff, glass:0x88bdea, grid:0x25374c};
// The 3D frame follows the car. Source samples and exported seed coordinates stay immutable.
export function trailStrokes(frame, emit) {
  const {car, samples, index, preview} = frame;
  const sin = Math.sin(car.yaw), cos = Math.cos(car.yaw);
  const position = p => {
    const f = (p.xMm - car.xMm) / 1000, r = (p.yMm - car.yMm) / 1000;
    return [-f * sin + r * cos, (p.zMm - car.zMm) / 1000, -f * cos - r * sin];
  };
  // Draw recent nearby motion at native resolution. The complete route is
  // available by seeking through the same saved samples, including long stops.
  let next = [0, 0.05, 0];
  for (let i = index; i >= Math.max(0, index - 640); i--) {
    const point = position(samples[i]);
    point[1] += 0.05;
    if (Math.hypot(...point) < 180 && Math.hypot(...next) < 180) emit(next, point, ink.trail);
    next = point;
  }
  const gridF = Math.floor(car.xMm / 5000) * 5000, gridR = Math.floor(car.yMm / 5000) * 5000;
  const grid = (f,r) => position({xMm:gridF+f, yMm:gridR+r, zMm:car.zMm-120});
  for (let n = -40000; n <= 40000; n += 5000) {
    emit(grid(n,-40000),grid(n,40000),ink.grid);
    emit(grid(-40000,n),grid(40000,n),ink.grid);
  }
  function polyline(points, color) {
    for (let j = 1; j < points.length; j++) emit(points[j-1], points[j], color);
  }
  if (preview) {
    const p=frame.planOrigin, s=Math.sin(p.yawMrad/1000), c=Math.cos(p.yawMrad/1000);
    const planPoint=([f,r,u]) => position({xMm:p.xMm+f*c-r*s, yMm:p.yMm+f*s+r*c, zMm:p.zMm+u+80});
    for (const line of preview.lanes ?? []) polyline(line.map(planPoint), ink.lane);
    polyline((preview.path ?? []).map(planPoint), ink.plan);
  }
  // Wireframe sedan with a sloping windshield and shorter front hood. Nose is -Z.
  const ring = (width, height, front, rear) => [
    [-width,height,front],[width,height,front],[width,height,rear],[-width,height,rear]
  ];
  const sill = ring(.92,.25,-2.35,2.25), shoulder = ring(.96,.82,-2.25,2.12);
  const glass = ring(.82,.87,-1.42,1.48), roof = ring(.68,1.52,-.58,.88);
  for (const [lower, upper, color] of [[sill,shoulder,ink.car],[glass,roof,ink.glass]]) {
    for(let i=0;i<4;i++) {
      emit(lower[i],lower[(i+1)%4],color); emit(upper[i],upper[(i+1)%4],color); emit(lower[i],upper[i],color);
    }
  }
  for (const x of [-.97,.97]) for (const z of [-1.48,1.43]) {
    const wheel = [];
    for(let i=0;i<=10;i++) {
      const a=i*Math.PI/5;
      wheel.push([x,.32+.32*Math.cos(a),z+.32*Math.sin(a)]);
    }
    polyline(wheel,ink.car);
  }
}

const maxSegments = 2048;
function cameraFor(T) {
  const c = new T.PerspectiveCamera(46,1,.15,240);
  c.position.set(8.5,12.5,15);
  c.lookAt(0,0,-4);
  c.updateMatrixWorld();
  return c;
}

export function createTrailGpu(T, renderer) {
  const scene = new T.Scene(), camera = cameraFor(T);
  scene.background = new T.Color(0x0c1422);
  const geometry = new T.BufferGeometry(), material = new T.LineBasicMaterial({vertexColors:true});
  const locations = new T.BufferAttribute(new Float32Array(maxSegments*6),3);
  const colors = new T.BufferAttribute(new Float32Array(maxSegments*6),3);
  geometry.setAttribute('position',locations);geometry.setAttribute('color',colors);
  const lines = new T.LineSegments(geometry,material);lines.frustumCulled=false;scene.add(lines);
  return {draw(frame,w,h) {
    camera.aspect=w/h;camera.updateProjectionMatrix();
    let vertex=0;
    trailStrokes(frame,(a,b,tint)=>{
      if(vertex>=2*maxSegments)return;
      const r=((tint>>16)&255)/255,g=((tint>>8)&255)/255,blue=(tint&255)/255;
      for(const point of [a,b]) {
        locations.setXYZ(vertex,...point);colors.setXYZ(vertex,r,g,blue);vertex++;
      }
    });
    geometry.setDrawRange(0,vertex);locations.needsUpdate=true;colors.needsUpdate=true;
    renderer.render(scene,camera);
  },dispose(){geometry.dispose();material.dispose();}};
}

export function createTrailCanvas(T, ctx) {
  const camera=cameraFor(T), a=new T.Vector3(), b=new T.Vector3();
  return (frame,w,h)=>{
    camera.aspect=w/h;camera.updateProjectionMatrix();
    ctx.fillStyle='#0c1422';ctx.fillRect(0,0,w,h);
    trailStrokes(frame,(first,last,color)=>{
      a.fromArray(first).applyMatrix4(camera.matrixWorldInverse);
      b.fromArray(last).applyMatrix4(camera.matrixWorldInverse);
      // Clip edges that cross the near plane before the perspective divide.
      const near=-camera.near;
      if(a.z>=near && b.z>=near)return;
      if(a.z>=near)a.lerp(b,(near-a.z)/(b.z-a.z));
      else if(b.z>=near)b.lerp(a,(near-b.z)/(a.z-b.z));
      a.applyMatrix4(camera.projectionMatrix);b.applyMatrix4(camera.projectionMatrix);
      ctx.strokeStyle='#'+color.toString(16).padStart(6,'0');
      ctx.lineWidth = color === ink.grid ? 0.8 : color === ink.trail ? 2.5 : 1.75;
      ctx.beginPath();ctx.moveTo((a.x+1)*w/2,(1-a.y)*h/2);
      ctx.lineTo((b.x+1)*w/2,(1-b.y)*h/2);ctx.stroke();
    });
  };
}
