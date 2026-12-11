import {createDrivingTrailPass} from './driving-trail-pass.js';

function openGpu(T,canvas,gl,options) {
  // r128 adds context listeners synchronously, before initialization can
  // throw. Capture the registrations until a disposable renderer exists.
  const registrations=[], add=canvas.addEventListener;
  const original=Object.getOwnPropertyDescriptor(canvas,'addEventListener');
  try {
    canvas.addEventListener=function(...args) {
      registrations.push(args);
      return add.apply(canvas,args);
    };
    return new T.WebGLRenderer({canvas,context:gl,...options});
  } catch (error) {
    for (const args of registrations) canvas.removeEventListener(...args);
    throw error;
  } finally {
    if (original) Object.defineProperty(canvas,'addEventListener',original);
    else delete canvas.addEventListener;
  }
}

// The bundled Three r128 camera also powers the Canvas projection when a GPU
// context is unavailable. No player renderer or animation loop is acquired.
export function createSavedTrailRenderer(canvas) {
  const T=globalThis.THREE;
  if (!T) throw Error('Telemetry renderer unavailable: the bundled 3D library failed to load.');
  const options = {antialias:true,alpha:false};
  let surface=canvas, gl, renderer, maxDisplaySide;
  try {
    gl=canvas.getContext('webgl2',options) ?? canvas.getContext('webgl',options);
    if (gl) {
      maxDisplaySide=Math.min(gl.getParameter(gl.MAX_RENDERBUFFER_SIZE), ...gl.getParameter(gl.MAX_VIEWPORT_DIMS));
      renderer=openGpu(T,canvas,gl,options);
    }
  } catch {
    // A canvas bound to WebGL cannot be rebound to a 2D context.
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
    surface=canvas.cloneNode(false);
    canvas.replaceWith(surface);
    canvas.width=canvas.height=1;
  }
  const ctx = renderer ? null : surface.getContext('2d');
  if (!renderer && !ctx) throw Error('Telemetry graphics unavailable on this display.');
  const pass = createDrivingTrailPass(T,surface,{renderer,ctx,maxDisplaySide});
  return {surface,drawDrivingTrail:pass.drawDrivingTrail, dispose() {
    pass.dispose();
    if (renderer) {
      renderer.dispose();
      renderer.forceContextLoss();
      renderer=null;
    }
    surface.width=1; surface.height=1;
  }};
}
