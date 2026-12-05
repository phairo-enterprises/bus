// Relative mouse input keeps turning even after the cursor would reach an edge.
export function createLookLock(canvas, button, {canLook, look, notice}) {
  const doc=canvas.ownerDocument;
  let requested=false;
  const locked=()=>doc.pointerLockElement===canvas;
  function sync() {
    const active=locked();
    button.setAttribute('aria-pressed',String(active));
    button.textContent=active?'Unlock look':'Lock look';
    button.title=active?'Click the view or press Escape to unlock the mouse.':'Turn by moving the mouse without holding a button.';
  }
  function release() {
    requested=false;
    if(locked())doc.exitPointerLock();
  }
  function denied() {
    if(!requested)return;
    requested=false;
    notice('Mouse look could not lock. Click Lock look to try again.');
  }
  button.addEventListener('click',()=>{
    if(locked() || requested){release();return;}
    if(!canLook())return;
    requested=true;
    try{canvas.requestPointerLock()?.catch(denied);}catch{denied();}
  });
  doc.addEventListener('pointerlockchange',()=>{
    if(locked() && (!requested || !canLook())){release();return;}
    if(locked())canvas.focus({preventScroll:true});
    else requested=false;
    sync();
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
  sync();
  return {release,supported:typeof canvas.requestPointerLock==='function'};
}
