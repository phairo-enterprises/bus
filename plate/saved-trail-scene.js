// Retained coordinates use local forward/right/up millimetres. Rebase before
// converting to GPU floats: millimetre-scale fit errors survive long drives.
const styles = {
  observed: {color:'#66e3ac', dash:[], radius:8, sides:32},
  fitted: {color:'#f1bd59', dash:[6,4], radius:5, sides:4},
  predicted: {color:'#a6a3ff', dash:[2,4], radius:3, sides:3}
};
const kinds = Object.keys(styles);
const markerPose=(frame,kind)=>kind==='observed' && frame.interpolated ? frame.car : frame.state[kind];

function localPosition(target, point, bounds) {
  const {min,max} = bounds;
  return target.set(
    (point.yMm - (min[1]+max[1])/2)/1000,
    ((Number.isFinite(point.zMm) ? point.zMm : 0) - (min[2]+max[2])/2)/1000,
    ((min[0]+max[0])/2 - point.xMm)/1000
  );
}

function placeCamera(camera, {record,view}, w, h) {
  const {min,max} = record.bounds;
  const radius = Math.max(0.1, Math.hypot(max[0]-min[0], max[1]-min[1], max[2]-min[2])/2000);
  camera.aspect = w/h;
  const halfAngle = camera.fov*Math.PI/360;
  const limitingAngle = Math.atan(Math.tan(halfAngle)*Math.min(1,camera.aspect));
  const distance = 1.12*radius/(Math.sin(limitingAngle)*view.zoom);
  const horizontal = distance*Math.cos(view.elevation);
  camera.position.set(horizontal*Math.sin(view.azimuth), distance*Math.sin(view.elevation), horizontal*Math.cos(view.azimuth));
  camera.near = Math.max(radius*1e-5, distance-radius*1.1);
  camera.far = distance+radius*1.2;
  camera.lookAt(0,0,0);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  return 2*distance*Math.tan(halfAngle)/h;
}

// Both projection backends use the same marker polygons and CSS-pixel radii.
function markerOutline(kind) {
  const {sides,radius} = styles[kind];
  return Array.from({length:sides}, (_,i) => {
    const angle = i*2*Math.PI/sides;
    return [radius*Math.sin(angle), radius*Math.cos(angle), 0];
  });
}

function trackObjects(T, record, kind) {
  const {color,dash} = styles[kind];
  const materialOptions = {color,depthTest:false,depthWrite:false};
  const group = new T.Group(), positions = [], distances = [], singles = [];
  const previous = new T.Vector3(), current = new T.Vector3();
  for (const run of record.paths[kind]) {
    if (!run.length) continue;
    localPosition(previous,run[0],record.bounds);
    if (run.length === 1) singles.push(...previous.toArray());
    let distance = 0;
    for (let i=1; i<run.length; i++) {
      localPosition(current,run[i],record.bounds);
      positions.push(...previous.toArray(),...current.toArray());
      distances.push(distance);
      distance += previous.distanceTo(current);
      distances.push(distance);
      previous.copy(current);
    }
  }
  const lineGeometry = new T.BufferGeometry();
  lineGeometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  const lineMaterial = dash.length ? new T.LineDashedMaterial(materialOptions) : new T.LineBasicMaterial(materialOptions);
  if (dash.length) lineGeometry.setAttribute('lineDistance',new T.Float32BufferAttribute(distances,1));
  const line = new T.LineSegments(lineGeometry,lineMaterial);
  group.add(line);
  const pointGeometry = new T.BufferGeometry();
  pointGeometry.setAttribute('position',new T.Float32BufferAttribute(singles,3));
  group.add(new T.Points(pointGeometry,new T.PointsMaterial({...materialOptions,size:4,sizeAttenuation:false})));
  const markerGeometry = new T.BufferGeometry();
  markerGeometry.setAttribute('position',new T.Float32BufferAttribute(markerOutline(kind).flat(),3));
  const marker = new T.LineLoop(markerGeometry,new T.LineBasicMaterial(materialOptions));
  group.add(marker);
  // At coincident locations, dashed and dotted paths reveal the solid stroke.
  const order = kinds.indexOf(kind);
  for (const object of group.children) object.renderOrder = order;
  marker.renderOrder = kinds.length+order;
  return {group,update(frame,camera,h,worldPixel) {
    group.visible = kind!=='predicted' || Boolean(frame.state.forecast);
    if (dash.length) {
      lineMaterial.dashSize = dash[0]*worldPixel;
      lineMaterial.gapSize = dash[1]*worldPixel;
    }
    const pose = markerPose(frame,kind);
    marker.visible = Boolean(pose);
    if (!pose) return;
    localPosition(marker.position,pose,record.bounds);
    const depth = -current.copy(marker.position).applyMatrix4(camera.matrixWorldInverse).z;
    marker.scale.setScalar(2*depth/(camera.projectionMatrix.elements[5]*h));
    marker.quaternion.copy(camera.quaternion);
  },dispose() {
    for (const object of group.children) { object.geometry.dispose(); object.material.dispose(); }
  }};
}

// A capture preview supplies shape and a source timestamp, with no per-vertex
// arrival times. Render the captured polyline only while the adapter selects it.
function previewLine(T) {
  let geometry = new T.BufferGeometry(), current;
  const material = new T.LineDashedMaterial({color:styles.predicted.color,depthTest:false,depthWrite:false});
  const line = new T.Line(geometry,material);
  line.renderOrder=2;
  return {line,update(frame,worldPixel) {
    const path = frame.state.preview?.path;
    line.visible = Boolean(path?.length);
    if (!line.visible) { current=null; return; }
    if (current!==path) {
      const point = new T.Vector3(), vertices = [];
      for (const pose of path) vertices.push(...localPosition(point,pose,frame.record.bounds).toArray());
      geometry.dispose();
      geometry=new T.BufferGeometry();
      geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
      line.geometry=geometry;
      line.computeLineDistances();
      current=path;
    }
    material.dashSize=styles.predicted.dash[0]*worldPixel;
    material.gapSize=styles.predicted.dash[1]*worldPixel;
  },dispose() { geometry.dispose(); material.dispose(); }};
}

export function savedTrailGpu(T, renderer, camera) {
  const scene = new T.Scene();
  scene.background = new T.Color(0x0c1422);
  let current = null, tracks = [], preview;
  function dispose() {
    for (const track of tracks) { scene.remove(track.group); track.dispose(); }
    if (preview) { scene.remove(preview.line); preview.dispose(); preview=null; }
    tracks = []; current = null;
  }
  return {draw(frame,w,h) {
    if (frame.record!==current) {
      dispose();
      current = frame.record;
      if (current.bounds) {
        tracks = kinds.map(kind=>trackObjects(T,current,kind));
        for (const track of tracks) scene.add(track.group);
        preview=previewLine(T); scene.add(preview.line);
      }
    }
    if (current.bounds) {
      const worldPixel = placeCamera(camera,frame,w,h);
      for (const track of tracks) track.update(frame,camera,h,worldPixel);
      preview.update(frame,worldPixel);
    }
    renderer.render(scene,camera);
  },dispose};
}

export function savedTrailCanvas(T, ctx, camera) {
  const previous=new T.Vector3(), current=new T.Vector3(), a=new T.Vector3(), b=new T.Vector3();
  function screen(p,w,h) {
    p.applyMatrix4(camera.projectionMatrix);
    return [(p.x+1)*w/2,(1-p.y)*h/2];
  }
  return (frame,w,h) => {
    ctx.fillStyle='#0c1422'; ctx.fillRect(0,0,w,h);
    const {record,state} = frame;
    if (!record.bounds) return;
    placeCamera(camera,frame,w,h);
    const near = -camera.near;
    const viewPoint = (target,point) => localPosition(target,point,record.bounds).applyMatrix4(camera.matrixWorldInverse);
    for (const kind of kinds) {
      let runs = record.paths[kind];
      if (kind==='predicted') {
        runs = state.forecast ? runs : [];
        if (state.preview?.path?.length) runs = [...runs,state.preview.path];
      }
      const style = styles[kind];
      ctx.strokeStyle = ctx.fillStyle = style.color;
      ctx.lineWidth = 1.75; ctx.setLineDash(style.dash);
      ctx.beginPath();
      for (const run of runs) {
        if (!run.length) continue;
        viewPoint(previous,run[0]);
        if (run.length===1 && previous.z<near) {
          const [x,y] = screen(a.copy(previous),w,h);
          ctx.fillRect(x-2,y-2,4,4);
        }
        for (let i=1; i<run.length; i++) {
          viewPoint(current,run[i]);
          a.copy(previous); b.copy(current);
          if (a.z<near || b.z<near) {
            const entering = a.z>=near;
            if (entering) a.lerp(b,(near-a.z)/(b.z-a.z));
            else if (b.z>=near) b.lerp(a,(near-b.z)/(a.z-b.z));
            if (i===1 || entering) ctx.moveTo(...screen(a,w,h));
            ctx.lineTo(...screen(b,w,h));
          }
          previous.copy(current);
        }
      }
      ctx.stroke();
    }
    ctx.setLineDash([]);
    for (const kind of kinds) {
      const pose = markerPose(frame,kind);
      if (!pose || (kind==='predicted' && !state.forecast) || viewPoint(a,pose).z>=near) continue;
      const [x,y] = screen(a,w,h);
      ctx.strokeStyle = styles[kind].color; ctx.beginPath();
      markerOutline(kind).forEach(([dx,dy],i)=>ctx[i?'lineTo':'moveTo'](x+dx,y-dy));
      ctx.closePath(); ctx.stroke();
    }
  };
}
