const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');
const {pathToFileURL} = require('node:url');
const {deepStrictEqual, strictEqual} = require('node:assert');
const skia = require(process.env.CANVAS_MODULE || '@napi-rs/canvas');
const [, , sourcePath, outputPath] = process.argv;
if (!sourcePath || !outputPath) throw new Error('Usage: node replay-quarry.cjs GAME_TREE OUTPUT_DIRECTORY');
const source = path.resolve(sourcePath), output = path.resolve(outputPath);
const T = require(path.join(source, 'vendor/three-r128.min.js'));
const frameWidth = 640, frameHeight = 360;
const sha = value => createHash('sha256').update(value).digest('hex');

function makeCanvas() {
  const canvas = skia.createCanvas(frameWidth, frameHeight);
  Object.assign(canvas, {
    style: {}, ownerDocument: documentStub, clientWidth: frameWidth, clientHeight: frameHeight,
    addEventListener() {}, removeEventListener() {}, setAttribute() {},
    getBoundingClientRect: () => ({left: 0, top: 0, width: frameWidth, height: frameHeight})
  });
  return canvas;
}
const documentStub = {createElement: makeCanvas};
Object.assign(globalThis, {THREE: T, window: new EventTarget(), document: documentStub,
  Path2D: skia.Path2D, ImageData: skia.ImageData, devicePixelRatio: 1, localStorage: {getItem: () => null, setItem() {}}});
const moduleUrl = moduleName => pathToFileURL(path.join(source, 'plate', moduleName + '.js'));
function replaceOnce(code, before, after) {
  strictEqual(code.split(before).length, 2, 'Source changed at ' + before);
  return code.replace(before, after);
}

async function rendererFor(mode, canvas) {
  const url = moduleUrl('render-fallback');
  let code = fs.readFileSync(url, 'utf8').replace(/from '(\.\/[^']+)'/g, (_, rel) => "from '" + new URL(rel, url) + "'");
  const hook = 'options.observeCabinet?.(state,camera,canvas.clientHeight);';
  code = replaceOnce(code, hook, hook + '\n options.recordReplayPose(camera,volume);');
  if (mode === 'mask') {
    code = replaceOnce(code, 'const exterior=courtyard?exteriorInk:stageVoidInk;', "const exterior=courtyard?'#00ffff':stageVoidInk;");
    code = replaceOnce(code, 'ctx.fillStyle=exterior;ctx.fill(cutPath);', "ctx.fillStyle='#df6eaf';ctx.fill(cutPath);");
  }
  if (mode === 'sky') {
    const vertex = 'const vertex=project(p);vertex.inside=true;return vertex;';
    code = replaceOnce(code, vertex, 'const vertex=project(p);vertex.inside=true;vertex.volume={...volume,floorShadows:[]};return vertex;');
  }
  const {createFallbackRenderer} = await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'));
  return createFallbackRenderer(canvas);
}

// Record actual matrices after the follow camera, body orientation and clip planes are set.
// Positive local Z is the avatar's forward ray. The Three.js camera looks along negative local Z.
function readPose(camera, volume) {
  const scale = new T.Vector3(), quaternion = new T.Quaternion(), position = new T.Vector3();
  function pose(matrix, sign) {
    matrix.decompose(position, quaternion, scale);
    const forward = new T.Vector3(0, 0, sign).applyQuaternion(quaternion);
    const up = new T.Vector3(0, 1, 0).applyQuaternion(quaternion);
    return {xyz: position.toArray(), quaternionXYZW: quaternion.toArray(), forward: forward.toArray(), up: up.toArray()};
  }
  return {eye: pose(volume.transform, 1), camera: pose(camera.matrixWorld, -1),
    fovDegrees: camera.fov, clip: [camera.near, camera.far]};
}

async function main() {
  fs.mkdirSync(output, {recursive: true});
  const [landmarks, loader, catalog, plate, geometry] = await Promise.all(
    ['world-landmarks','courtyard-stream','courtyard-catalog','tectonic-plates','community-geometry'].map(n => import(moduleUrl(n))));
  const tileRows = id => JSON.parse(fs.readFileSync(path.join(source, catalog.TERRAIN_CHUNKS[id].url)));
  const stream = loader.createCourtyardStream(() => {}, async id => tileRows(id));
  const [, ramp] = Object.keys(catalog.TERRAIN_CHUNKS).flatMap(tileRows).find(([,p]) => p.id === 'quarry-descent');
  const z = (ramp.minZ + ramp.maxZ) / 2;
  stream.around(ramp.minX, z, 960);
  await new Promise(resolve => setImmediate(resolve));
  stream.around(ramp.minX, z, 960);
  const layout = stream.layout({places: landmarks.WORLD_PLACES, space: landmarks.worldSpace, signature:'quarry', drifts:new Map()});
  const map = {id:'backup-strats', space:layout.space, worldLayout:layout, spawn:[ramp.minX,ramp.floor], checkpoints:[]};
  const route = [.02,.27,.5,.27,.02];
  const frames = route.map((fraction,i) => ({frame:i, tick:i * 25, fraction, modes:{}}));
  const states = [];
  for (const mode of ['normal','mask','sky']) {
    const canvas=makeCanvas(), renderer=await rendererFor(mode,canvas);
    renderer.setView('follow');
    const state={mode:'play',mapId:map.id,map,arrival:1,phase:0,devices:[],markers:[],
      actor:{facing:1,lookX:1,lookZ:0,lookPitch:0,lookRoll:0,color:'#96e5ed'}};
    const images=[];
    for (const frame of frames) {
      const x=ramp.minX+frame.fraction*(ramp.maxX-ramp.minX);
      Object.assign(state.actor,{x,y:plate.plateFloorAt(ramp,x,z),z});
      state.tick=frame.tick;
      renderer.setZoom(1);
      let pose;
      renderer.draw(state,{reducedMotion:true, recordReplayPose(camera,volume){pose=readPose(camera,volume);}});
      if (!pose) throw new Error('Missing pose for drawn frame ' + frame.frame);
      if (frame.pose) deepStrictEqual(frame.pose,pose);
      else frame.pose=pose;
      const png=canvas.toBuffer('image/png'), name=mode+'-'+frame.frame+'.png';
      fs.writeFileSync(path.join(output,name),png);
      frame.modes[mode]={file:name,sha256:sha(png)};
      const image=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height);
      images.push(image);
      frame.buffer=[canvas.width,canvas.height];
    }
    renderer.destroy();
    states.push(images);
  }
  const [normal,mask,sky]=states;
  for(const frame of frames){
    const i=frame.frame, base=normal[i].data, paint=mask[i].data, control=sky[i].data;
    const counts={black:0,blackExterior:0,blackRearMask:0,exteriorChangedToSky:0};
    for(let p=0;p<base.length;p+=4){
      if(base[p] || base[p+1] || base[p+2])continue;
      counts.black++;
      if(paint[p]===0 && paint[p+1]===255 && paint[p+2]===255){
        counts.blackExterior++;
        if(control[p]===6 && control[p+1]===9 && control[p+2]===15)counts.exteriorChangedToSky++;
      }
      if(paint[p]===223 && paint[p+1]===110 && paint[p+2]===175)counts.blackRearMask++;
    }
    frame.pixels=counts;
  }
  const result={route:'quarry-descent',map:map.id,renderer:'Canvas fallback / Skia',view:'follow',zoom:1,
    unitsPerMetre:geometry.unitsPerMetre,rendererSHA256:sha(fs.readFileSync(moduleUrl('render-fallback'))),
    frames, returnPixelsMatch: ['normal','mask','sky'].every(m=>frames[0].modes[m].sha256===frames[4].modes[m].sha256 &&
      frames[1].modes[m].sha256===frames[3].modes[m].sha256)};
  fs.writeFileSync(path.join(output,'poses-and-pixels.json'), JSON.stringify(result,null,2)+'\n');
  console.log('Captured '+frames.length+' synchronized poses in three draw modes. Return pixels match: '+result.returnPixelsMatch);
}
main().catch(error=>{console.error(error.message);process.exitCode=1;});
