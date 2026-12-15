// The look strip fills the space below the scene. Share the renderer gesture state
// across the seam without routing keyboard contacts or dock taps to world picks.
// Resolve the press once, at the same surfaces used for layout. Map panes are
// display sources. Their scale and count never partition the camera touchpad.
// A cursor can click AND turn. Only a press owned by the mouse may pick.
// The keyboard and the bumper dispatch commands on their own elements.
export function canPointAtWorld(canvas,event){
  const doc=canvas.ownerDocument;
  return !event.defaultPrevented && !doc?.pointerLockElement &&
    (event.pointerType==='mouse' || doc?.getElementById?.('max-mouse')?.ownsPress?.(event)===true);
}

export function bindLookPointers(canvas,lookStrip,down,move,release,wheel){
  const start=event=>{
    const onScene=event.currentTarget===canvas;
    if(!onScene && event.pointerType!=='touch' && event.pointerType!=='mouse')return;
    // The fitted strip can sit over the rear of the canvas. Share the look
    // gesture, but never select a cabinet through the dock or its divider.
    const pick=onScene && canPointAtWorld(canvas,event);
    // A bare touch still owns the camera drag, including a bumper wake.
    // Only a stationary release on the physical LA screen may place a point.
    const mapTouch=!pick && onScene && event.pointerType==='touch' && !canvas.ownerDocument?.pointerLockElement &&
      canvas.closest?.('#plate[data-cabinet-map="la-cabinet"]');
    const band=(pick || mapTouch) && lookStrip?.getBoundingClientRect?.();
    const inStrip=band && event.clientX>=band.left && event.clientX<band.right &&
      event.clientY>=band.top && event.clientY<band.bottom;
    down(event,!inStrip && (pick || (mapTouch?'la-cabinet':false)));
  };
  const surfaces=lookStrip?[canvas,lookStrip]:[canvas];
  const handlers=[['pointerdown',start],['pointermove',move],['pointerup',release],
    ['pointercancel',release],['lostpointercapture',release]];
  if(wheel)handlers.push(['wheel',wheel,{passive:false}]);
  for(const surface of surfaces)for(const [type,handler,options] of handlers)surface.addEventListener(type,handler,options);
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
