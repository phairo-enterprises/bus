import {paintVoidStars} from './immersion.js';

// Reuse the actual Immersion void sky, not another 3D scene, a generated
// replacement title, or a new UI. The existing keyboard remains in charge.
export function createVoidConsoleSurface(root,scene,{paint=paintVoidStars,observer=globalThis.ResizeObserver}={}){
  let active=false,surface,resize;
  const size=()=>[Math.max(1,root.clientWidth),Math.max(1,root.clientHeight)];
  function redraw(){
    if(!active)return;
    const [w,h]=size();
    if(surface.width!==w||surface.height!==h)paint(surface,w,h);
  }
  function show(){
    if(active)return;
    surface??=root.ownerDocument.createElement('canvas');
    surface.id='void-console-surface';
    surface.setAttribute('aria-hidden','true');
    surface.width=surface.height=0;
    root.insertBefore(surface,scene);
    root.dataset.voidConsole='true';active=true;
    redraw();
    if(observer){resize=new observer(redraw);resize.observe(root);}
  }
  function hide(){
    if(!active)return;
    active=false;resize?.disconnect();resize=null;
    delete root.dataset.voidConsole;
    surface.remove();surface.width=surface.height=0;
  }
  return {show,hide,get active(){return active;}};
}
