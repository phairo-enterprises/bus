import {createFallbackRenderer} from './render-fallback.js?v=void-20261202-1';
import {createPlateRenderer} from './plate-play-render.js?v=void-20261202-1';
import {createCourtyardMap} from './plate-runtime.js?v=void-20261202-1';
import {createCourtyardStream} from './courtyard-stream.js';
import {createLocalPlates} from './local-link-plates.js?v=void-20261202-1';
import {WORLD_PLACES,worldSpace} from './world-landmarks.js?v=void-20261202-1';
import {WORLD_ACTIVITY_MAPS,houseResults} from './activities-world.js?v=local-world-20261202-2';
import {resolveSceneDependencies} from './scene-dependencies.js';

export function savedCourtyardLayout(scene,environment=resolveSceneDependencies(scene)){
  const plates=createLocalPlates(scene.app);
  const roster=scene.app.platePresences?.roster;
  if(roster!==undefined){
    if(!Array.isArray(roster) || roster.some(row=>typeof row?.title!=='string' || typeof row.id!=='string')){
      throw Error('Invalid saved city roster.');
    }
    plates.setExamples(roster);
  }
  if(environment)plates.setCommunityParts(environment.parts);
  const base=plates.layout??{places:WORLD_PLACES,space:worldSpace,signature:'courtyard'};
  return environment?.compose(base)??base;
}

// A private map and observation lens. No participant, movement driver, editable
// workshop, network seat, or shared renderer camera is installed in this view.
export function createSavedScenePresentation(scene,canvas,onChange,
  {makeStream=createCourtyardStream,makeCanvas=createFallbackRenderer}={}){
  let renderer,host,gpu,hub,stream,layout,lastFrame,anchor,anchorRoom;
  let terrainTimer=null,disposed=false,layoutError='';
  const {app}=scene;
  const environment=resolveSceneDependencies(scene);
  let attachmentCities=[];

  function courtyard(){
    if(hub)return;
    if(app.cityTectonics!=null){
      const cities=app.cityTectonics.cities;
      if(!Array.isArray(cities) || cities.some(city=>typeof city?.id!=='string'))throw Error('Invalid saved cityTectonics.cities.');
      attachmentCities=cities.filter(city=>city.attachments?.boxes?.length).map(city=>city.id);
    }
    layout=savedCourtyardLayout(scene,environment);
    const rebuild=()=>{hub=createCourtyardMap(stream.layout(layout),environment?.gravity??true);};
    stream=makeStream(rebuild);
    rebuild();
  }

  function scheduleTerrainPaint(){
    if(terrainTimer!==null || !stream.loading)return;
    terrainTimer=setTimeout(()=>{
      terrainTimer=null;
      if(disposed || !lastFrame?.actor || lastFrame.room!=='world')return;
      if(stream.loading){scheduleTerrainPaint();return;}
      try{
        const description=draw(lastFrame);
        onChange?.(description);
      }
      catch(error){showSurface(false);onChange?.('Courtyard terrain · '+error.message);}
    },100);
  }

  function releaseGPU(){
    if(!gpu)return;
    gpu.destroy();
    const gl=canvas.getContext('webgl2')||canvas.getContext('webgl');
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
    gpu=null;
  }
  function startRenderer(){
    if(host)return;
    host=canvas.ownerDocument.createElement('div');
    host.style.cssText='position:relative;width:100%;height:100%;min-width:0;min-height:0;overflow:hidden';
    canvas.replaceWith(host);host.append(canvas);
    const win=canvas.ownerDocument.defaultView;
    if(win.WebGLRenderingContext || win.WebGL2RenderingContext){
      gpu=createPlateRenderer(canvas,{canControl:()=>false,transientView:'follow'});
      // Older renderer builds can retain a first-person or free working lens.
      if(gpu && gpu.viewState().view!=='follow')releaseGPU();
    }
    renderer=gpu??makeCanvas(canvas,{canControl:()=>false,transientView:'follow'});
  }
  function showSurface(visible){
    canvas.hidden=!visible;
    if(host)host.hidden=!visible;
  }
  // A stationary shot shows a full jump against the floor. Crossing the
  // margin moves the lens only as far as necessary to keep the body in view.
  function lens(actor,room,floor){
    if(anchorRoom!==room || !anchor){
      const y=Math.abs(actor.y-floor)<145?floor-48:actor.y;
      anchor={x:actor.x,y,z:actor.z};anchorRoom=room;
    }
    for(const axis of ['x','y','z']){
      const margin=axis==='y'?82:70;
      anchor[axis]=Math.max(actor[axis]-margin,Math.min(anchor[axis],actor[axis]+margin));
    }
    const dx=122,dy=88,dz=192,length=Math.hypot(dx,dy,dz);
    return {x:anchor.x+dx,y:anchor.y-dy,z:anchor.z+dz,lookX:-dx/length,lookY:-dy/length,lookZ:-dz/length,
      facing:-1,fov:52};
  }

  let comparisonSource,comparisonMap;
  function draw(frame,compare){
    if(disposed)return '';
    lastFrame=frame;
    const {actor,room,tick}=frame;
    if(!actor || !room || frame.mode==='gap'){
      showSurface(false);
      if(renderer && !gpu){
        const surface=renderer.frameSource();
        surface.getContext('2d').clearRect(0,0,surface.width,surface.height);
      }
      return room?'':'Historical room unavailable';
    }
    let map,description;
    if(room==='world'){
      if(!layoutError){
        try{courtyard();}
        catch(error){layoutError='Saved courtyard layout unavailable · '+error.message;}
      }
      if(layoutError){showSurface(false);return layoutError;}
      if(compare && !environment && attachmentCities.length)throw Error('Saved workshop geometry is unavailable for comparison.');
      const ready=stream.around(actor.x,actor.z,960);
      if(compare && !ready){
        if(stream.loading)return null;
        throw Error('Required courtyard terrain is unavailable.');
      }
      map=hub; // Installing a completed terrain apron replaces the private map.
      description=map.name+' · saved courtyard layout';
      if(!ready){
        description+=' · courtyard terrain tiles '+(stream.loading?'loading':'unavailable')+' near ('+
          Math.round(actor.x)+', '+Math.round(actor.z)+')';
        scheduleTerrainPaint();
      }
      if(environment)description+=' · '+environment.packages.length+' bundled workshop plates';
      else if(attachmentCities.length)description+=' · workshop meshes unavailable for '+attachmentCities.join(', ');
    }else{
      map=WORLD_ACTIVITY_MAPS.find(entry=>entry.worldActivity===room);
      if(!map){showSurface(false);return 'Saved room geometry unavailable · '+room;}
      description=map.name+(app.room===room?' · saved room layout':' · authored room layout');
    }
    if(!globalThis.THREE){showSurface(false);return 'Renderer dependency unavailable · THREE';}
    startRenderer();
    if(!renderer){showSurface(false);return 'Renderer dependency unavailable · WebGL or Canvas 2D';}
    showSurface(true);
    if(compare){
      // A normal replay can share the immutable room templates. Never hand a
      // paired renderer the application's own activity, terrain or device data.
      if(comparisonSource!==map){
        comparisonMap=structuredClone(map);
        comparisonSource=map;
      }
      map=comparisonMap;
    }
    const pose={lookX:0,lookZ:-1024,facing:1,...actor,id:'recorded-body'};
    const worldActivity=room===app.room?{completedGates:app.gate??0,turn:app.turn??0,witness:app.witness===true,
      lastMove:app.lastMove??'',houseResults:room==='house'?houseResults(app):null}:null;
    if(room!=='world' && room!==app.room)description+=' · activity state unavailable';
    const state={tick,map,mapId:map.id,mode:'replay',actor:pose,devices:map.devices??[],worldActivity};
    // The ordinary Canvas preview uses an optical pass without a Fields pair.
    // Comparisons use the private renderer’s paired follow view on both paths.
    if(compare)return compare(renderer,state,canvas,description);
    if(gpu)gpu.draw(state,{reducedMotion:true});
    else{
      const w=Math.max(1,canvas.clientWidth||canvas.width),h=Math.max(1,canvas.clientHeight||canvas.height);
      const ratio=Math.min(1,480/w,360/h);
      const width=Math.max(1,Math.round(w*ratio)),height=Math.max(1,Math.round(h*ratio));
      if(canvas.width!==width)canvas.width=width;
      if(canvas.height!==height)canvas.height=height;
      renderer.draw({...state,peers:[pose]},{opticalEye:lens(pose,room,map.space?.floor)});
    }
    return description+' · standard sphere';
  }
  async function compareFrame(frame,compare,current){
    while(current() && !disposed){
      const result=draw(frame,compare);
      if(result===null){await new Promise(resolve=>setTimeout(resolve,100));continue;}
      if(typeof result==='string')throw Error(result || 'Replay image unavailable.');
      return result;
    }
    throw Error('Replay capture closed.');
  }
  return {draw:frame=>draw(frame),compareFrame,destroy(){
    disposed=true;
    clearTimeout(terrainTimer);terrainTimer=null;lastFrame=null;
    if(gpu)releaseGPU();else renderer?.destroy();
    renderer=null;showSurface(false);
  }};
}
