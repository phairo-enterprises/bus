// A modal dialog receives pointer events for its backdrop, including taps on
// the in-world newsroom board visible behind it. Retain the initial contact so
// a compatibility click from opening the dialog cannot close it again.
export function bindPanelBackdrop(panel,activate){
  let press=null;
  function outside(event){
    if(event.target!==panel)return false;
    const bounds=panel.getBoundingClientRect();
    return event.clientX<bounds.left || event.clientX>bounds.right || event.clientY<bounds.top || event.clientY>bounds.bottom;
  }
  function reset(){press=null;}
  function moved(event){
    if(press && Math.hypot(event.clientX-press.x,event.clientY-press.y)>=6)reset();
  }
  panel.addEventListener('pointerdown',event=>{
    if(press || event.isPrimary===false || event.button!==0 || !outside(event)){reset();return;}
    press={x:event.clientX,y:event.clientY};
  });
  panel.addEventListener('pointermove',moved);
  panel.addEventListener('pointercancel',reset);
  panel.addEventListener('click',event=>{
    moved(event);
    const tap=press && outside(event);
    reset();
    if(tap)activate(event.clientX,event.clientY);
  });
  panel.addEventListener('close',reset);
}
