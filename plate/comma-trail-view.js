import {createCommaRoadLines, forEachCommaRoadSegment} from './comma-road-lines.js';
import {COMMA_LIVE_MS} from './comma-input.js';
import {createGravyAvatar, drawGravyAvatar} from './gravy-avatar.js';
import {savedTrailGpu, savedTrailCanvas} from './saved-trail-scene.js';

// Only an observed sample supplies motion. Interpolation, fitted controls
// and forecasts have separate display paths.
export function motionReading(point, recorded=false) {
  const data=point?.telemetry;
  const quantity=(value,scale,unit)=>Number.isFinite(value)?value/scale+unit:'unavailable';
  const fields=['Relative yaw '+quantity(point?.yawMrad,1,' mrad')];
  if(!data)return fields.concat('Vehicle data unavailable').join(' · ');
  fields.push('Speed '+quantity(data.speedMmps,1000,' m/s'),
    'Acceleration '+quantity(data.accelMmps2,1000,' m/s²'),
    'Pitch '+quantity(data.pitchMrad,1,' mrad'),
    'Standstill '+(data.standstill===true?'yes':data.standstill===false?'no':'unavailable'));
  // Saved trails already list available controls alongside the source time.
  if(!recorded || typeof data.gear!=='string')fields.push('gear '+(data.gear??'unavailable'));
  if(!recorded || !Number.isFinite(data.steeringMdeg))fields.push('steering angle '+quantity(data.steeringMdeg,1000,'°'));
  if(!Number.isFinite(data.commandAccelMmps2))fields.push('acceleration request unavailable');
  if(recorded){
    if(typeof data.gasPressed!=='boolean')fields.push('gas pedal unavailable');
    if(typeof data.brakePressed!=='boolean')fields.push('brake pedal unavailable');
  }
  return fields.join(' · ');
}

// A display pose has no measurement identity. Keep samples and their
// clocks intact, especially when a fit or a forecast shares the timeline.
function markerPose(a,b,time) {
  if(!a)return null;
  if(!b || time<=a.tMs || time>=b.tMs)
    return {xMm:a.xMm,yMm:a.yMm,zMm:a.zMm??null,yaw:Number.isFinite(a.yawMrad)?a.yawMrad/1000:null};
  const t=(time-a.tMs)/(b.tMs-a.tMs);
  const mix=k=>a[k]+t*(b[k]-a[k]);
  const delta=(b.yawMrad-a.yawMrad)/1000;
  const yaw=Number.isFinite(a.yawMrad) && Number.isFinite(b.yawMrad)
    ? a.yawMrad/1000+t*Math.atan2(Math.sin(delta),Math.cos(delta)) : null;
  return {xMm:mix('xMm'),yMm:mix('yMm'),zMm:Number.isFinite(a.zMm)&&Number.isFinite(b.zMm)?mix('zMm'):null,yaw};
}

// Session coordinates are local millimetres: forward, right, up. Convert to
// the engine's right-handed presentation frame (right, up, backward) only for drawing.
export function createTrailPlayback() {
  let samples = [], trip, segment, live = false, preview = null;
  let playing = false, time = 0, previousFrame = null, firstTime = 0, updatedAt = 0, poseAt;
  let more = false, bounds = null, record = null, selectedIndex = null;
  let loop = null;
  const length = () => record ? record.sampleTimes.length : samples.length;
  const sampleTime = index => record ? record.sampleTimes.at(index) : samples.at(index).tMs;
  const endTime = () => record?.endTime ?? sampleTime(-1);
  function seek(value, index=null) {
    if (!length()) return;
    selectedIndex = index;
    time = Math.max(sampleTime(0), Math.min(endTime(), value));
    if (time >= endTime()) playing = false;
    previousFrame = null;
  }
  function select(index) {
    if (!Number.isInteger(index) || index<0 || index>=length()) throw Error('Sample unavailable.');
    playing=false;
    seek(sampleTime(index),index);
  }
  function repeat(first,last) {
    if (first==null) { loop=null; return; }
    if (!record || !Number.isInteger(first) || !Number.isInteger(last) ||
        first<0 || last>=length() || first>=last || sampleTime(first)>=sampleTime(last))
      throw Error('Select a forward interval with distinct sample times.');
    select(first);
    loop={first,last,start:sampleTime(first),end:sampleTime(last),jumps:0};
    playing=true;
  }
  function step(direction) {
    if (live || !length()) return;
    let index;
    if (selectedIndex !== null && sampleTime(selectedIndex) === time) {
      index = selectedIndex + direction;
    } else {
      let lo = 0, hi = length();
      while (lo < hi) {
        const mid = Math.floor((lo + hi) / 2);
        if (direction > 0 ? sampleTime(mid) <= time : sampleTime(mid) < time) lo = mid + 1;
        else hi = mid;
      }
      index = direction > 0 ? lo : lo-1;
    }
    // Test the requested index before clamping. While playing, selectedIndex
    // can still name the first sample even after the clock has moved on.
    if (loop && (index<loop.first || index>loop.last)) {
      index=direction>0?loop.first:loop.last;
      loop.jumps++;
    }
    select(Math.max(0, Math.min(length()-1,index)));
  }
  function receive(data, now = performance.now()) {
    const incoming = data?.samples ?? [];
    if (data?.live && live && trip === data.trip &&
        (data.segment < segment || (segment === data.segment &&
          (!incoming.length || incoming.at(-1).tMs <= samples.at(-1)?.tMs)))) return;
    const age = data?.ageMs === undefined ? 0 : data.ageMs;
    updatedAt = Number.isSafeInteger(age) && age >= 0 ? now - age : -Infinity;
    const continuation = !record && !data?.record && data?.append && trip === data.trip && segment === data.segment;
    record = data?.record ?? null;
    loop = null;
    if (!continuation) {
      samples = [];
      bounds = null;
      previousFrame = null;
      playing = false;
      selectedIndex = null;
    }
    more = Boolean(data?.more);
    live = Boolean(data?.live);
    poseAt = live ? null : data?.poseAt;
    preview = data?.preview ?? null;
    trip = data?.trip;
    segment = data?.segment;
    if (record) {
      firstTime = time = record.sampleTimes[0] ?? 0;
      selectedIndex = record.sampleTimes.length ? 0 : null;
      return;
    }
    if (!continuation && incoming.length) firstTime = incoming[0].tMs;
    for (const p of live && incoming.length > 2048 ? incoming.slice(-2048) : incoming) {
      if (p.tMs <= (samples.at(-1)?.tMs ?? -Infinity)) continue;
      samples.push(p);
      if (!bounds) bounds = {min:[p.xMm,p.yMm,p.zMm], max:[p.xMm,p.yMm,p.zMm]};
      [p.xMm,p.yMm,p.zMm].forEach((value,i) => {
        bounds.min[i] = Math.min(bounds.min[i], value);
        bounds.max[i] = Math.max(bounds.max[i], value);
      });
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
    if (!length()) return null;
    if (playing && previousFrame !== null) time += Math.max(0, now - previousFrame);
    previousFrame = now;
    const start = firstTime, end = endTime();
    const nextPart = more && playing && time >= end;
    if (loop && playing && time>loop.end) {
      // Land on the exact first observation, even at a duplicated clock.
      time=loop.start;
      selectedIndex=loop.first;
      loop.jumps++;
    } else if (loop && time===loop.end) selectedIndex=loop.last;
    if (!loop && time >= end) { if (!record || playing) time = end; playing = false; more = false; }
    // The saved view shares this clock, but its three sources keep their own poses.
    if (record) {
      const state=record.at(Math.floor(time),selectedIndex);
      const {observed,nextPosition}=state;
      const car=markerPose(observed,nextPosition,time);
      const interpolated=Boolean(car && nextPosition && time>observed.tMs && time<nextPosition.tMs);
      return {record,start,end,time,playing,loop,selectedIndex:sampleTime(selectedIndex)===time?selectedIndex:null,state,car,interpolated};
    }
    let lo = 0, hi = samples.length;
    while (lo + 1 < hi) {
      const mid = Math.floor((lo + hi) / 2);
      if (samples[mid].tMs <= time) lo = mid;
      else hi = mid;
    }
    const a = samples[lo], b = samples[lo + 1] ?? a;
    const stale = live && now - updatedAt >= COMMA_LIVE_MS;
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
    const fitted = poseAt?.(time);
    const car = fitted ? {xMm:fitted.xMm, yMm:fitted.yMm, zMm:fitted.zMm, yaw:fitted.yawMrad/1000}
      : markerPose(a,b,time);
    return {start, end, time, live, stale, playing, nextPart, samples, index:lo, bounds,
      telemetry:a.telemetry, preview:plan, planOrigin,
      car};
  }
  // Revised saved trails keep the displayed clock, even when the new fit has
  // less coverage. A missing forecast becomes an empty interval.
  function revise(next) {
    if (!record || !next.sampleTimes.length) throw Error('No saved drive to revise.');
    const selected=selectedIndex!==null && sampleTime(selectedIndex)===time ? record.sampleRow?.(selectedIndex) : null;
    record = next;
    loop = null;
    firstTime = next.sampleTimes[0];
    selectedIndex = previousFrame = null;
    if (selected) {
      const i=next.sampleTimes.findIndex((t,index)=>t===time && next.sampleRow?.(index)?.index===selected.index);
      if (i>=0) selectedIndex=i;
    }
    if (time >= endTime()) playing = false;
  }
  return {receive, revise, frame, seek, select, repeat, step, suspend(){ previousFrame = null; },
    toggle() {
      if (live || length() < 2) return;
      if (!loop && time >= endTime()) {
        seek(sampleTime(0));
        selectedIndex = 0;
      }
      playing = !playing;
      previousFrame = null;
    }};
}

const avatarRadius = 16/29;

// The default camera stays fixed over the recorded coordinates so the sphere
// moves across the screen, including when every optional line is hidden.
function spherePosition(frame, aspect) {
  if (frame.showRoad || !frame.bounds) return [0,0,0];
  const {min,max} = frame.bounds;
  const span = max.map((n,i) => n-min[i]);
  const metresPerMm = Math.min(.001, 8 * Math.min(1,aspect)/Math.max(1,Math.hypot(...span)));
  const relative = [frame.car.xMm,frame.car.yMm,frame.car.zMm].map((value,i) =>
    (value - (min[i]+max[i])/2)*metresPerMm);
  return [relative[1], relative[2], -relative[0]];
}

// Optional predicted geometry uses a metre-for-metre camera beside the sphere.
// Pose samples and exported seed coordinates remain independent of the display.
function predictionPose(frame) {
  if (!frame.showRoad || !frame.preview) return null;
  const {car,planOrigin:p}=frame;
  const sine=Math.sin(car.yaw), cosine=Math.cos(car.yaw), yaw=p.yawMrad/1000-car.yaw;
  const f=(p.xMm-car.xMm)/1000, r=(p.yMm-car.yMm)/1000;
  return {x:-f*sine+r*cosine, y:(car.zMm-p.zMm)/1000, z:-f*cosine-r*sine,
    lookX:Math.sin(yaw),lookZ:-Math.cos(yaw)};
}

export function trailStrokes(frame, emit) {
  forEachCommaRoadSegment(predictionPose(frame),frame.preview,(a,b,tint) =>
    emit([a.x,a.y,a.z],[b.x,b.y,b.z],tint),1);
}

function cameraFor(T) {
  const camera = new T.PerspectiveCamera(46,1,.15,240);
  camera.position.set(6,8,12);
  camera.lookAt(0,.5,0);
  camera.updateMatrixWorld();
  return camera;
}

export function createTrailGpu(T, renderer) {
  // Legacy live geometry needs the portrait texture. A saved-data scene only
  // allocates telemetry strokes and sample markers, even on first open.
  let live, saved;
  return {draw(frame,w,h) {
    if (frame.record) {
      saved ??= savedTrailGpu(T,renderer,cameraFor(T));
      saved.draw(frame,w,h);
    } else {
      live ??= createLegacyTrailGpu(T,renderer);
      live.draw(frame,w,h);
    }
  },dispose() { saved?.dispose(); live?.dispose(); saved=live=null; }};
}

function createLegacyTrailGpu(T, renderer) {
  const scene = new T.Scene(), camera = cameraFor(T);
  scene.background = new T.Color(0x0c1422);
  const roads=createCommaRoadLines(T,scene,1);
  const resources=[];
  const avatar = createGravyAvatar(T, resource => {resources.push(resource); return resource;});
  avatar.scale.setScalar(1/29);
  scene.add(avatar);
  return {draw(frame,w,h) {
    camera.aspect=w/h;camera.updateProjectionMatrix();
    avatar.position.fromArray(spherePosition(frame,camera.aspect));
    roads.update(predictionPose(frame),frame.preview);
    renderer.render(scene,camera);
  },dispose(){roads.dispose();for(const resource of resources)resource.dispose();}};
}

export function createTrailCanvas(T, ctx) {
  const camera=cameraFor(T), a=new T.Vector3(), b=new T.Vector3(), center=new T.Vector3();
  let saved;
  return (frame,w,h)=>{
    if (frame.record) {
      saved ??= savedTrailCanvas(T,ctx,cameraFor(T));
      saved(frame,w,h);
      return;
    }
    camera.aspect=w/h;camera.updateProjectionMatrix();
    ctx.fillStyle='#0c1422';ctx.fillRect(0,0,w,h);
    trailStrokes(frame,(first,last,color)=>{
      a.fromArray(first).applyMatrix4(camera.matrixWorldInverse);
      b.fromArray(last).applyMatrix4(camera.matrixWorldInverse);
      const near=-camera.near;
      if(a.z>=near && b.z>=near)return;
      if(a.z>=near)a.lerp(b,(near-a.z)/(b.z-a.z));
      else if(b.z>=near)b.lerp(a,(near-b.z)/(a.z-b.z));
      a.applyMatrix4(camera.projectionMatrix);b.applyMatrix4(camera.projectionMatrix);
      ctx.strokeStyle='#'+color.toString(16).padStart(6,'0');ctx.lineWidth=1.75;
      ctx.beginPath();ctx.moveTo((a.x+1)*w/2,(1-a.y)*h/2);
      ctx.lineTo((b.x+1)*w/2,(1-b.y)*h/2);ctx.stroke();
    });
    center.fromArray(spherePosition(frame,camera.aspect));
    center.y+=avatarRadius;
    center.applyMatrix4(camera.matrixWorldInverse);
    const px=avatarRadius * h * camera.projectionMatrix.elements[5]/(-2*center.z);
    center.applyMatrix4(camera.projectionMatrix);
    drawGravyAvatar(ctx,(center.x+1)*w/2,(1-center.y)*h/2,px);
  };
}
