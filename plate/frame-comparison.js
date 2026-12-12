import {renderingResources} from './rendering-resources.js';
import {comparisonDimensions} from './frame-comparison-record.js';
import {replayDigest} from './replay-digest.js';

// Copy synchronously before WebGL presents or reuses its default framebuffer.
export function copyComparisonFrame(source,preserveAlpha=false){
  comparisonDimensions(source.width,source.height);
  const copy=source.ownerDocument.createElement('canvas');
  copy.width=source.width;copy.height=source.height;
  // Preserve alpha during an isolated replay so a non-opaque source fails
  // the RGBA8 compatibility check instead of being flattened onto black.
  const context=copy.getContext('2d',{alpha:preserveAlpha});
  if(!context)throw Error('No canvas available for the frame copy.');
  context.drawImage(source,0,0);
  if(context.isContextLost?.())throw Error('Frame copy lost the canvas context.');
  return renderingResources.comparison(copy);
}

// JSON canonicalizes signed zero. Normalize the projection before display too.
const number=value=>Number.isFinite(value)?(value===0?0:value):null;
const identifier=value=>typeof value==='string'&&value.length?value:null;

function cameraSnapshot(renderer){
  const view=renderer.viewState?.(),basis=renderer.opticalBasis?.();
  const camera={view:identifier(view?.view),slot:identifier(view?.slot),zoom:number(view?.zoom),
    height:number(view?.cameraHeight),sightline:identifier(view?.sightline),nearEndpoint:identifier(view?.nearEndpoint),
    levelFollow:view?.levelFollow??null,
    near:number(basis?.near),far:number(basis?.far),fov:number(basis?.fov),aspect:number(basis?.aspect)};
  for(const name of ['eye','right','up','forward']){
    for(const axis of ['X','Y','Z'])camera[name+axis]=number(basis?.[name]?.[axis.toLowerCase()]);
  }
  const projection=basis?.projection;
  return {...camera,projectionX:number(projection?.x),projectionY:number(projection?.y),
    offsetX:number(projection?.offsetX),offsetY:number(projection?.offsetY)};
}

// One draw owns both passes. Read the view at the Fields boundary and the
// temporary atlas at the sphere boundary, before the renderer releases it.
export function captureComparison(renderer,state,options,source={}){
  const before=renderer.fields.inspect();
  const restore=before.outerComparison;
  const config=before.configured;
  // Layout signatures can include full occupant and geometry records. Bind
  // the same layout as the renderer without copying the scene into the file.
  const room=identifier(state.map?.room?.signature);
  const layout=room??identifier(state.map?.worldLayout?.signature);
  const revision=identifier(state.map?.revision);
  const metadata={
    capturedAt:new Date().toISOString(),tick:Number.isSafeInteger(state.tick)?state.tick:null,
    mapId:identifier(state.mapId??state.map?.id),environmentRevision:identifier(source.environmentRevision)??revision,
    titleBuild:identifier(source.titleBuild),plateBuild:identifier(source.plateBuild),
    renderer:identifier(renderer.graphicsDevice?.()??source.renderer),camera:null,
    configured:{centerMetres:number(config?.center),outerMetres:number(config?.outer),farResolution:number(config?.resolution),
      outerComparison:restore??null,graphicsEdition:source.graphicsEdition??null,centerRaster:source.centerRaster??null,
      worldRaster:source.worldRaster??null,lighting:source.lighting??null,cabinetDetail:source.cabinetDetail??null,
      reducedMotion:options.reducedMotion??null},
    effective:{revisionSource:source.environmentRevision?'Scene assets':revision?'Map revision':null,
      layoutSource:room?'Room':layout?'World layout':null,layoutSha256:layout?replayDigest(layout):null,
      scoped:options.scoped??null,screenId:identifier(source.screenId)}
  };
  const pair={metadata};
  let failure;
  function compareFrame(mode,surface){
    if(failure)return;
    try{
      if(!surface)throw Error('No '+(mode==='fields'?'Fields':'Outer sphere')+' image available for the current frame.');
      const camera=mode==='fields'||source.checkPass?cameraSnapshot(renderer):null;
      source.checkPass?.(mode,camera);
      pair[mode]=copyComparisonFrame(surface,Boolean(source.checkPass));
      if(mode==='fields'){
        const settings=renderer.fields.inspect();
        metadata.camera=camera;
        Object.assign(metadata.effective,{centerMetres:number(settings.centerDistance),outerMetres:number(settings.middleDistance),
          farResolution:number(renderer.fields.farResolution?.()),fieldsOuterComparison:settings.outerComparison??null,
          viewportWidth:number(source.viewportWidth),viewportHeight:number(source.viewportHeight),
          devicePixelRatio:number(source.devicePixelRatio)});
      }else{
        const atlas=renderer.sphereComparison?.();
        Object.assign(metadata.effective,{sphereFaceSize:number(atlas?.faceSize),sphereFaces:atlas?.faces?.join(', ')??null,
          sphereFacePixels:atlas?.facePixels?.map(([w,h])=>w+' × '+h).join(', ')??null});
      }
    }catch(error){
      // Let both passes and the renderer's normal cleanup finish.
      failure=error;
    }
  }
  try{
    if(restore)renderer.fields.setOuterComparison(false);
    renderer.draw(state,{...options,compareFrame,drawMap:null,projection:false});
  }finally{
    if(restore)renderer.fields.setOuterComparison(true);
  }
  if(failure)throw failure;
  if(!pair.fields||!pair.sphere)throw Error('The renderer did not deliver a complete pair.');
  if(pair.fields.width!==pair.sphere.width||pair.fields.height!==pair.sphere.height)
    throw Error('The captured frames have different dimensions.');
  return pair;
}

// The original Canvas composite still works for display-only protected frames.
export function differencePreview({fields,sphere}){
  const difference=copyComparisonFrame(fields);
  const ctx=difference.getContext('2d');
  ctx.globalCompositeOperation='difference';
  ctx.drawImage(sphere,0,0);
  return difference;
}

// Read each captured image once. For packages use the same opaque difference
// operation on bytes, avoiding blend rounding and a third temporary canvas.
export function readComparison({fields,sphere,metadata}){
  const {width,height}=fields;
  const length=comparisonDimensions(width,height);
  if(sphere.width!==width||sphere.height!==height)throw Error('The captured frames have different dimensions.');
  function read(image){
    const ctx=image.getContext('2d');
    if(!ctx||ctx.isContextLost?.())throw Error('Image readback unavailable.');
    const data=ctx.getImageData(0,0,width,height).data;
    if(ctx.isContextLost?.()||data.length!==length)throw Error('Incomplete image readback.');
    return data;
  }
  const a=read(fields),b=read(sphere);
  const delta=new Uint8ClampedArray(a.length);
  for(let i=0;i<delta.length;i+=4){
    if(a[i+3]!==255||b[i+3]!==255)throw Error('Opaque frame readback failed.');
    delta[i]=Math.abs(a[i]-b[i]);
    delta[i+1]=Math.abs(a[i+1]-b[i+1]);
    delta[i+2]=Math.abs(a[i+2]-b[i+2]);
    delta[i+3]=255;
  }
  for(const data of [a,b,delta])renderingResources.comparison(data);
  return {width,height,metadata,fields:a,sphere:b,difference:delta};
}
