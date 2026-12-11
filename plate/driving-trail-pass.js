import {createTrailGpu,createTrailCanvas} from './comma-trail-view.js';
import {worldPixelRatio} from './plate-display.js';

// The driving-session renderer connection, usable with a player surface or
// an inspector's dedicated surface. The owner retains camera/input ownership.
export function createDrivingTrailPass(T, canvas, {renderer,ctx,surface=canvas,maxDisplaySide,resizeGpu}={}) {
  let gpu, paint, disposed=false, previousWidth, previousHeight, previousScale;
  return {drawDrivingTrail(frame) {
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if (disposed || !w || !h) return false;
    const ratio=worldPixelRatio(w,h,globalThis.devicePixelRatio,maxDisplaySide);
    surface.style.opacity='';
    if (renderer) {
      if (resizeGpu) resizeGpu(w,h,ratio);
      else if (w!==previousWidth || h!==previousHeight || ratio!==previousScale) {
        renderer.setDrawingBufferSize(w,h,ratio);
        previousWidth=w; previousHeight=h; previousScale=ratio;
      }
      gpu ??= createTrailGpu(T,renderer);
      gpu.draw(frame,w,h);
    } else {
      const width=Math.max(1,Math.round(w*ratio)),height=Math.max(1,Math.round(h*ratio));
      if (surface.width!==width || surface.height!==height) {surface.width=width; surface.height=height;}
      ctx.setTransform(width/w,0,0,height/h,0,0);
      paint ??= createTrailCanvas(T,ctx);
      paint(frame,w,h);
    }
    return true;
  },dispose() { disposed=true; gpu?.dispose(); gpu=paint=null; }};
}
