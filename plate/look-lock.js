// The look strip fills the space below the scene. Share the renderer gesture state
// across the seam without routing keyboard contacts or dock taps to world picks.
export function bindLookPointers(canvas,lookStrip,down,move,release){
  const start=event=>{
    if(event.currentTarget===canvas || event.pointerType==='touch')down(event);
  };
  const surfaces=lookStrip?[canvas,lookStrip]:[canvas];
  const handlers=[['pointerdown',start],['pointermove',move],['pointerup',release],
    ['pointercancel',release],['lostpointercapture',release]];
  for(const surface of surfaces)for(const [type,handler] of handlers)surface.addEventListener(type,handler);
  return ()=>{for(const surface of surfaces)for(const [type,handler] of handlers)surface.removeEventListener(type,handler);};
}

// Relative mouse input keeps turning even after the cursor would reach an edge.
export function createLookLock(canvas, {canLook, look, notice}) {
  const doc=canvas.ownerDocument;
  let requested=false;
  const locked=()=>doc.pointerLockElement===canvas;
  function release() {
    requested=false;
    if(locked())doc.exitPointerLock();
  }
  function denied() {
    if(!requested)return;
    requested=false;
    notice('Mouse look could not lock. Select Lock look to try again.');
  }
  function toggle(){
    if(locked() || requested){release();return;}
    if(!canLook())return;
    requested=true;
    try{canvas.requestPointerLock()?.catch(denied);}catch{denied();}
  }
  doc.addEventListener('pointerlockchange',()=>{
    if(locked() && (!requested || !canLook())){release();return;}
    if(locked())canvas.focus({preventScroll:true});
    else requested=false;
  });
  doc.addEventListener('pointerlockerror',denied);
  doc.addEventListener('mousemove',event=>{
    if(!locked())return;
    if(!canLook()){release();return;}
    look(event.movementX,event.movementY,Boolean(event.buttons&2));
  });
  // Consume the unlock click before the ordinary tap-to-open cabinet control.
  // Keep the lock through pointerup so no half-completed drag reaches the renderer.
  for(const type of ['pointerdown','pointerup','click']){
    doc.addEventListener(type,event=>{
      if(!locked())return;
      event.stopImmediatePropagation();
      if(type==='click' && event.button===0)release();
    },true);
  }
  return {toggle,locked,release,supported:typeof canvas.requestPointerLock==='function'};
}
